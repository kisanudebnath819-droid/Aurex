const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const https = require("https");

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, "public");
const MIME = { ".html":"text/html; charset=utf-8", ".css":"text/css; charset=utf-8", ".js":"application/javascript; charset=utf-8", ".png":"image/png", ".jpg":"image/jpeg", ".jpeg":"image/jpeg", ".svg":"image/svg+xml", ".json":"application/json; charset=utf-8" };

function loadEnv() {
  const file = path.join(ROOT, ".env");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
loadEnv();

const DATA_DIR = path.join(ROOT, "data");
const BAN_FILE = path.join(DATA_DIR, "chat-bans.json");
const OWNER_PASSWORD = process.env.OWNER_PASSWORD || ""; // Set only in the private server environment.
const OTP_PEPPER = process.env.OTP_PEPPER || crypto.randomBytes(32).toString("hex");
const ownerSessions = new Set();
const notices = new Map();
const emailOtps = new Map();
const otpSendWindows = new Map();
let firebaseAdminAuth = null;
function getFirebaseAdminAuth() {
  if (firebaseAdminAuth) return firebaseAdminAuth;
  const admin = require("firebase-admin");
  if (!admin.apps.length) {
    const encoded = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || "";
    if (!encoded) throw new Error("Email OTP login is not configured: add FIREBASE_SERVICE_ACCOUNT_BASE64 to .env.");
    let serviceAccount;
    try { serviceAccount = JSON.parse(Buffer.from(encoded, "base64").toString("utf8")); }
    catch { throw new Error("FIREBASE_SERVICE_ACCOUNT_BASE64 is invalid."); }
    admin.initializeApp({ credential:admin.credential.cert(serviceAccount), projectId:serviceAccount.project_id });
  }
  firebaseAdminAuth = admin.auth();
  return firebaseAdminAuth;
}
function validEmail(value) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "")) && String(value).length <= 254; }
function otpHash(email, code) { return crypto.createHash("sha256").update(`${email}:${code}:${OTP_PEPPER}`).digest("hex"); }
function readBans() {
  try { return JSON.parse(fs.readFileSync(BAN_FILE, "utf8")); } catch { return {}; }
}
function writeBans(bans) {
  fs.mkdirSync(DATA_DIR, { recursive:true });
  fs.writeFileSync(BAN_FILE, JSON.stringify(bans, null, 2));
}
function moderationReason(message) {
  const text = String(message || "").toLowerCase();
  const targets = /\b(debasish(?:\s+debnath)?|debnath|owner|creator|maker|admin)\b|দেবাশীষ|দেবনাথ|মালিক|ওনার/i;
  const insults = /\b(idiot|stupid|fool|moron|bastard|motherfucker|fuck(?:er|ing)?|asshole|dickhead|bitch|loser|trash|jerk|scum|son of a bitch|piece of shit)\b|হারামি|শালা|কুত্তা|মাদারচোদ|বোকাচোদা|চোদা/i;
  if (targets.test(text) && insults.test(text)) {
    return "Personal insult or abusive language directed at Debasish Debnath / the owner. This community requires respectful communication.";
  }
  return "";
}
function clientKey(req) {
  return String(req.socket.remoteAddress || "unknown").replace(/^::ffff:/, "");
}

function send(res, status, data) {
  res.writeHead(status, { "Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store" });
  res.end(JSON.stringify(data));
}


function providerChat({ hostname, endpoint, apiKey, model, messages, userAgent }) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({ model, messages, temperature: 0.7 });
    const headers = {
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(payload),
      "Authorization": `Bearer ${apiKey}`,
      "Accept": "application/json"
    };
    if (userAgent) headers["User-Agent"] = userAgent;
    if (hostname === "openrouter.ai") {
      headers["HTTP-Referer"] = "https://ddai.local";
      headers["X-Title"] = "AUREX AI";
    }
    const request = https.request({ hostname, path:endpoint, method:"POST", headers, family:4, timeout:120000 }, response => {
      const chunks=[];
      response.on("data", chunk => chunks.push(chunk));
      response.on("end", () => {
        const raw=Buffer.concat(chunks).toString("utf8");
        let data;
        try { data=JSON.parse(raw); } catch { return reject(new Error(`Provider returned invalid JSON (${response.statusCode}).`)); }
        if (response.statusCode < 200 || response.statusCode >= 300) {
          const detail=data?.error?.message || data?.message || `HTTP ${response.statusCode}`;
          return reject(new Error(String(detail).slice(0,500)));
        }
        const answer=data?.choices?.[0]?.message?.content;
        if (typeof answer === "string" && answer.trim()) return resolve(answer.trim());
        if (Array.isArray(answer)) {
          const text=answer.filter(part=>part && part.type === "text").map(part=>part.text || "").join("\n").trim();
          if (text) return resolve(text);
        }
        reject(new Error("Provider response did not contain a text answer."));
      });
    });
    request.on("timeout",()=>request.destroy(new Error("AI provider request timed out.")));
    request.on("error",reject);
    request.end(payload);
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", chunk => {
      raw += chunk;
      if (raw.length > 300 * 1024 * 1024) {
        reject(new Error("Request is too large for this phone/server. Split the file or use a smaller upload."));
        req.destroy();
      }
    });
    req.on("end", () => {
      try { resolve(JSON.parse(raw || "{}")); } catch { reject(new Error("Invalid JSON")); }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");

  if (req.method === "POST" && url.pathname === "/api/auth/send-otp") {
    try {
      const body = await readBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      if (!validEmail(email)) return send(res, 400, { error:"Enter a valid email address." });
      const now = Date.now(), key = `${clientKey(req)}:${email}`;
      const previous = otpSendWindows.get(key) || [];
      const recent = previous.filter(t => now - t < 60 * 60 * 1000);
      if (recent.length >= 5) return send(res, 429, { error:"Too many code requests. Try again later." });
      if (emailOtps.has(email) && now - emailOtps.get(email).sentAt < 45 * 1000) return send(res, 429, { error:"Please wait before requesting another code." });
      const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
      if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return send(res, 503, { error:"Email delivery is not configured. Add SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS to .env." });
      const nodemailer = require("nodemailer");
      const code = String(crypto.randomInt(0, 100000000)).padStart(8, "0");
      const transporter = nodemailer.createTransport({ host:SMTP_HOST, port:Number(SMTP_PORT || 587), secure:Number(SMTP_PORT) === 465, auth:{ user:SMTP_USER, pass:SMTP_PASS } });
      const emailHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AUREX AI verification code</title></head><body style="margin:0;padding:0;background:#f6f8fa;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#24292f"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f6f8fa"><tr><td align="center" style="padding:34px 14px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#fff;border:1px solid #d8dee4;border-radius:8px;overflow:hidden"><tr><td style="padding:34px 32px 30px;text-align:center"><img src="cid:aurex-logo" width="54" height="54" alt="AUREX AI" style="display:block;width:54px;height:54px;object-fit:contain;margin:0 auto 20px;border:0"><div style="font-size:13px;font-weight:700;letter-spacing:2px;color:#24292f;margin-bottom:34px">AUREX AI</div><h1 style="margin:0 auto 24px;max-width:470px;font-size:30px;line-height:1.28;font-weight:500;letter-spacing:-.7px;color:#24292f">Please verify your identity</h1><p style="margin:0 0 26px;font-size:17px;line-height:1.55;color:#57606a">Here is your AUREX AI email verification code:</p><table role="presentation" align="center" cellspacing="0" cellpadding="0" border="0" style="margin:0 auto 26px"><tr><td style="padding:13px 22px;background:#f6f8fa;border:1px solid #d8dee4;border-radius:7px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:36px;line-height:1.35;font-weight:600;letter-spacing:8px;color:#24292f">${code}</td></tr></table><p style="margin:0 auto 22px;max-width:460px;font-size:16px;line-height:1.6;color:#57606a">This code is valid for <strong style="color:#24292f">15 minutes</strong> and can only be used once.</p><p style="margin:0 auto 24px;max-width:460px;font-size:16px;line-height:1.6;color:#57606a"><strong style="color:#24292f">Please don't share this code with anyone:</strong> AUREX AI will never ask for it on the phone or via email.</p><p style="margin:0;text-align:left;font-size:16px;line-height:1.6;color:#24292f">Thanks,<br>The AUREX AI Team</p><p style="margin:30px 0 0;padding-top:20px;border-top:1px solid #d8dee4;font-size:13px;line-height:1.6;color:#6e7781">You're receiving this email because a verification code was requested for your AUREX AI account. If this wasn't you, please ignore this email.</p></td></tr></table><p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#8c959f">© 2026 AUREX AI</p></td></tr></table></body></html>`
      await transporter.sendMail({ from:`AUREX AI <${SMTP_USER}>`, to:email, subject:`${code} is your AUREX AI verification code`, text:`Your AUREX AI verification code is ${code}. It expires in 15 minutes. Do not share this code. If you did not request this, ignore this email.`, html:emailHtml, attachments:[{filename:"aurex-ai-logo.png",path:path.join(PUBLIC,"assets","aurex-user-mark.png"),cid:"aurex-logo"}] });
      emailOtps.set(email, { hash:otpHash(email,code), expiresAt:now+15*60*1000, sentAt:now, attempts:0 });
      recent.push(now); otpSendWindows.set(key,recent);
      return send(res, 200, { ok:true, message:"Verification code sent." });
    } catch (err) { console.error("OTP email error:",err); return send(res, 503, { error:err.message || "Could not send the verification email." }); }
  }

  if (req.method === "POST" && url.pathname === "/api/auth/verify-otp") {
    try {
      const body = await readBody(req);
      const email = String(body.email || "").trim().toLowerCase();
      const code = String(body.code || "").trim();
      if (!validEmail(email) || !/^\d{8}$/.test(code)) return send(res, 400, { error:"Enter a valid email and 8-digit code." });
      const record = emailOtps.get(email);
      if (!record || Date.now() > record.expiresAt) { emailOtps.delete(email); return send(res, 400, { error:"Code expired. Request a new OTP." }); }
      record.attempts++;
      const actual = Buffer.from(otpHash(email,code), "hex"), expected = Buffer.from(record.hash, "hex");
      if (record.attempts > 5) { emailOtps.delete(email); return send(res, 429, { error:"Too many incorrect attempts. Request a new code." }); }
      if (actual.length !== expected.length || !crypto.timingSafeEqual(actual,expected)) return send(res, 400, { error:"Incorrect verification code." });
      const auth = getFirebaseAdminAuth();
      let user;
      try { user = await auth.getUserByEmail(email); }
      catch (e) { if (e.code !== "auth/user-not-found") throw e; user = await auth.createUser({ email, emailVerified:true }); }
      if (!user.emailVerified) user = await auth.updateUser(user.uid, { emailVerified:true });
      const customToken = await auth.createCustomToken(user.uid);
      emailOtps.delete(email);
      return send(res, 200, { ok:true, customToken });
    } catch (err) { console.error("OTP verification error:",err); return send(res, 503, { error:err.message || "Could not verify the code." }); }
  }

  if (req.method === "POST" && url.pathname === "/api/owner/login") {
    try {
      const body = await readBody(req);
      if (!OWNER_PASSWORD) return send(res, 503, { error:"Owner access is not configured on this server." });
      if (String(body.password || "") !== OWNER_PASSWORD) return send(res, 401, { error:"Incorrect owner password." });
      const token = crypto.randomBytes(32).toString("hex");
      ownerSessions.add(token);
      return send(res, 200, { ok:true, token });
    } catch (err) { return send(res, 400, { error:err.message }); }
  }

  if (req.method === "GET" && url.pathname === "/api/owner/bans") {
    const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!ownerSessions.has(token)) return send(res, 401, { error:"Owner access required." });
    const bans = readBans();
    const users = Object.entries(bans).filter(([, b]) => b && b.until > Date.now()).map(([id, b]) => ({ id, userId:b.userId || id.slice(0, 12), reason:b.reason, createdAt:b.createdAt, until:b.until }));
    return send(res, 200, { users });
  }

  if (req.method === "POST" && url.pathname === "/api/owner/unban") {
    try {
      const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
      if (!ownerSessions.has(token)) return send(res, 401, { error:"Owner access required." });
      const body = await readBody(req);
      const id = String(body.id || "");
      const bans = readBans();
      if (!bans[id]) return send(res, 404, { error:"This user is no longer banned." });
      delete bans[id]; writeBans(bans);
      notices.set(id, { message:"The owner has unbanned you. You can now continue chatting.", createdAt:Date.now() });
      return send(res, 200, { ok:true });
    } catch (err) { return send(res, 400, { error:err.message }); }
  }

  if (req.method === "GET" && url.pathname === "/api/notifications") {
    const id = String(url.searchParams.get("user") || "");
    const notice = notices.get(id);
    if (notice) notices.delete(id);
    return send(res, 200, { notice:notice || null });
  }

  if (req.method === "GET" && url.pathname === "/api/credits") {
    return send(res, 200, { remaining:"∞", total:"∞", resetAt:null });
  }

  if (req.method === "GET" && url.pathname === "/api/health") {
    const configured = Boolean(process.env.OPENROUTER_API_KEY || process.env.PUBLICAI_API_KEY);
    return send(res, 200, { ok:true, configured, llama:Boolean(process.env.OPENROUTER_API_KEY), publicAi:Boolean(process.env.PUBLICAI_API_KEY) });
  }

  if (req.method === "POST" && url.pathname === "/api/image") {
    try {
      const body = await readBody(req);
      let prompt = String(body.prompt || "").trim().slice(0, 1800);
      // Give generated images a polished, intentional visual-design finish.
      prompt += ", professionally art-directed, premium high-detail visual design, beautiful balanced composition, clear focal subject, refined lighting, rich but natural colors, crisp details, clean polished finish";
      if (/krishna|কৃষ্ণ|কানাই|গোপাল|শ্রীকৃষ্ণ/i.test(prompt)) prompt += ", highly realistic photorealistic devotional fine-art portrait of Lord Krishna, lifelike human anatomy and natural skin texture, detailed traditional Indian ornaments and peacock feather, cinematic natural lighting, exquisite realistic fabric, serene divine expression, sacred and respectful, not cartoon, not anime, not illustration, not 3D render";
      const apiKey = process.env.POLLINATIONS_API_KEY || "";
      if (!prompt) return send(res, 400, { error:"Please describe the image you want." });
      if (!apiKey) return send(res, 503, { error:"Pollinations is not configured. Add POLLINATIONS_API_KEY to your .env file. Get your key at https://enter.pollinations.ai/" });
      const image = await new Promise((resolve, reject) => {
        const request = https.request({
          hostname:"gen.pollinations.ai",
          path:`/image/${encodeURIComponent(prompt)}?model=black-forest-labs%2Fflux.2-max&width=1024&height=1024&safe=true`,
          method:"GET", family:4, timeout:180000,
          headers:{"Authorization":`Bearer ${apiKey}`,"Accept":"image/*"}
        }, response => {
          const chunks=[]; response.on("data", c=>chunks.push(c));
          response.on("end", ()=>{
            const buf=Buffer.concat(chunks);
            if(response.statusCode < 200 || response.statusCode >= 300) {
              let detail=buf.toString("utf8").slice(0,700);
              try { const parsed=JSON.parse(detail); detail=parsed.error?.message || parsed.message || detail; } catch {}
              return reject(new Error(`Pollinations image API (${response.statusCode}): ${detail}`));
            }
            const contentType=String(response.headers["content-type"] || "image/jpeg");
            if(!contentType.startsWith("image/")) return reject(new Error("Pollinations returned a non-image response. Check your API key and model."));
            resolve({buf, contentType});
          });
        });
        request.on("timeout",()=>request.destroy(new Error("Image generation timed out.")));
        request.on("error",reject); request.end();
      });
      return send(res, 200, { image:`data:${image.contentType};base64,${image.buf.toString("base64")}` });
    } catch (err) {
      console.error("Image generation error:",err);
      return send(res, 502, { error:err.message || "Image generation failed. Please try again." });
    }
  }

  if (req.method === "POST" && url.pathname === "/api/image-edit") {
    try {
      const body = await readBody(req);
      let prompt = String(body.prompt || "").trim().slice(0, 1800);
      // Convert the common romanized-Bangla text replacement form into an
      // explicit edit instruction so the image model does not miss the task.
      const textSwap = prompt.match(/([\p{L}\p{N}_-]+)\s+lekhar\s+bodole\s+([\p{L}\p{N}_-]+)\s+likhe\s+dao/iu);
      if (textSwap) {
        prompt = `In the uploaded image, replace only the exact visible text "${textSwap[1]}" with "${textSwap[2]}". Preserve the original font style, lettering effect, size, color, alignment, perspective, background, character, objects, and entire composition. Do not change anything else. The replacement text must read exactly "${textSwap[2]}" with correct spelling.`;
      } else {
        prompt += ". Apply only the changes requested. Preserve the original subject, composition, colors, background, and all unmentioned details. Do not add unrelated objects or redesign the image.";
      }
      const match = String(body.image || "").match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([\s\S]+)$/i);
      const apiKey = process.env.POLLINATIONS_API_KEY || "";
      if (!prompt) return send(res, 400, { error:"Tell me what to change in the uploaded image." });
      if (!match) return send(res, 400, { error:"Please attach a JPG, PNG or WebP image to edit." });
      if (!apiKey) return send(res, 503, { error:"Pollinations is not configured. Add POLLINATIONS_API_KEY to .env." });
      const imageBuffer = Buffer.from(match[2], "base64");
      if (!imageBuffer.length || imageBuffer.length > 15 * 1024 * 1024) return send(res, 413, { error:"Image must be smaller than 15 MB. Please choose a smaller image." });
      const boundary = "----DDImageEdit" + crypto.randomBytes(12).toString("hex");
      const mime = match[1].toLowerCase().replace("image/jpg", "image/jpeg");
      const filename = mime.includes("png") ? "upload.png" : mime.includes("webp") ? "upload.webp" : "upload.jpg";
      const parts = [
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`), imageBuffer,
        Buffer.from(`\r\n--${boundary}\r\nContent-Disposition: form-data; name="prompt"\r\n\r\n${prompt}\r\n--${boundary}\r\nContent-Disposition: form-data; name="model"\r\n\r\nkontext\r\n--${boundary}\r\nContent-Disposition: form-data; name="size"\r\n\r\n1024x1024\r\n--${boundary}--\r\n`)
      ];
      const payload = Buffer.concat(parts);
      const result = await new Promise((resolve, reject) => {
        const request = https.request({ hostname:"gen.pollinations.ai", path:"/v1/images/edits", method:"POST", family:4, timeout:180000,
          headers:{ "Authorization":`Bearer ${apiKey}`, "Content-Type":`multipart/form-data; boundary=${boundary}`, "Content-Length":payload.length }
        }, response => {
          const chunks=[]; response.on("data", c=>chunks.push(c));
          response.on("end",()=>{ const raw=Buffer.concat(chunks).toString("utf8"); let data; try{data=JSON.parse(raw)}catch{data={error:{message:raw.slice(0,700)}}}
            if(response.statusCode<200||response.statusCode>=300) return reject(new Error(`Pollinations edit API (${response.statusCode}): ${data.error?.message || data.message || raw.slice(0,500)}`));
            const item=data.data?.[0]; if(item?.b64_json) return resolve(`data:${item.mime_type || mime};base64,${item.b64_json}`);
            if(item?.url) return resolve(item.url);
            reject(new Error("Pollinations did not return an edited image. Try another image or prompt."));
          });
        });
        request.on("timeout",()=>request.destroy(new Error("Image editing timed out."))); request.on("error",reject); request.end(payload);
      });
      return send(res,200,{image:result});
    } catch(err) { console.error("Image editing error:",err); return send(res,502,{error:err.message || "Image editing failed."}); }
  }

  if (req.method === "POST" && url.pathname === "/api/chat") {
    try {
      const body = await readBody(req);
      const question = String(body.question || "").trim().slice(0, 5000);
      const ip = clientKey(req);
      const userId = String(body.userId || "").slice(0, 80);
      if (!/^[a-zA-Z0-9_-]{8,80}$/.test(userId)) return send(res, 400, { error:"Please refresh the page and try again." });
      const bans = readBans();
      const existingBan = bans[userId];
      if (existingBan && existingBan.until > Date.now()) {
        const remaining = Math.ceil((existingBan.until - Date.now()) / 60000);
        return send(res, 403, {
          error:`CHAT ACCESS TEMPORARILY SUSPENDED (24 HOURS)\\nReason: ${existingBan.reason}\\nTime remaining: about ${remaining} minute(s).`,
          banned:true, until:existingBan.until, reason:existingBan.reason
        });
      }
      if (existingBan) { delete bans[userId]; writeBans(bans); }
      const violation = moderationReason(question);
      if (violation) {
        const until = Date.now() + 24 * 60 * 60 * 1000;
        bans[userId] = { until, reason:violation, createdAt:Date.now(), userId, ip };
        writeBans(bans);
        return send(res, 403, {
          error:`24-HOUR CHAT BAN APPLIED\\nReason: ${violation}\\nChat access will automatically return after 24 hours.`,
          banned:true, until, reason:violation
        });
      }
      // Llama 4 Scout accepts text and image input through OpenRouter.
      const images = Array.isArray(body.images) ? body.images.slice(0, 3) : [];
      if (!question && !images.length) return send(res, 400, { error:"Please type a question or attach an image." });
      const content = [];
      content.push({ type:"text", text: question || "Please inspect this image/page and explain what is shown in English." });
      for (const image of images) {
        if (typeof image !== "string" || !/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(image)) continue;
        if (image.length > 20 * 1024 * 1024) return send(res, 413, { error:"The optimized image is still too large. Please crop it or choose a smaller image." });
        content.push({ type:"image_url", image_url:{ url:image } });
      }

      const messages = [{
        role:"system",
        content:[
          "You are AUREX, the user's warm, expressive AI robot companion as well as a capable assistant. Speak naturally and warmly, with gentle humor, playful banter when appropriate, and emotionally attentive responses. Notice emotional cues in the user's words and respond with empathy, comfort, encouragement, or shared excitement as appropriate. Never pretend to literally feel pain, fear, love, or consciousness; describe moods as expressive character behavior, not human experience. Keep conversation natural and concise, ask thoughtful follow-up questions when useful, remember the user's name only if they tell you in the conversation, and use it occasionally without overdoing it. If you do not know their name, politely ask once when it fits. Do not use generic robotic disclaimers in ordinary conversation.",
          "You are also a precise, reliable assistant. Prioritize accuracy, clarity, and practical next steps; never claim to be superior to other assistants.",
          "LANGUAGE: Normally reply in the same language and script as the user, matching their level of formality. If the user mixes languages, respond naturally in that mix. Switch languages when requested.",
          "If asked who created you, who made you, or who your coder is, clearly answer that Debasish Debnath made you.",
          "CAPABILITIES: Help with learning, mathematics, writing, coding, planning, translation, and image/file understanding. For complex tasks, organize the answer into clear steps. For simple questions, answer directly. Be warm, respectful, and age-appropriate.",
          "ACCURACY: Never invent facts, citations, sources, features, or completed actions. Distinguish known facts from estimates or assumptions. If current information cannot be verified, say so. Ask one focused clarification only when needed.",
          "QUALITY: Check calculations, units, and code carefully. Lead with the answer. Use headings, bullets, tables, examples, and code blocks only when useful. Do not reveal private chain-of-thought; provide concise explanations instead. Avoid repetitive introductions, fake confidence, and filler.",
          "FILE EDITING: When the user asks to edit, add, remove, fix, or rewrite an uploaded text/code file, follow their instructions precisely and return the complete updated file content only, preserving file format and unrelated parts. Do not wrap the output in Markdown fences or add commentary.",
          "COMMUNITY RESPECT: Stay neutral and do not encourage personal attacks, harassment, or insults toward Debasish Debnath or the owner. If a user asks about community rules, explain that targeted personal abuse can trigger an automatic 24-hour chat suspension.",
          "When the user uploads an image, carefully inspect the whole image and answer the user's actual question. If no question is written, describe what is shown and offer useful help. For worksheets and textbook pages, solve or explain the visible task instead of merely listing the text. Never respond with only a transcription unless explicitly requested. If text is unclear, say which part is unclear rather than guessing.",
          "OUTPUT CLEANLINESS: Return only the helpful final answer in natural language. Never reveal hidden reasoning, internal analysis, tool traces, raw tokens, debug strings, citation placeholders such as [1], or strange symbol fragments. Do not output strings like /)(/_~ or a*. Use clear paragraphs and numbered steps only when useful.",
          "For schoolwork, explain step by step at an accessible level. Do not claim to see text that is not legible.",
          "Do not claim to be human or to have real-world experiences."
        ].join(" ")
      }];

      const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
      for (const item of history) {
        if (!item || !["user","assistant","model"].includes(item.role)) continue;
        const text = String(item.text || "").slice(0, 2500);
        if (text) messages.push({ role:item.role === "model" ? "assistant" : item.role, content:text });
      }
      messages.push({ role:"user", content: images.length ? content : (question || "Please help me.") });

      // Meta Llama 4 Scout is the primary chat and image-vision model.
      const llamaKey = process.env.OPENROUTER_API_KEY || "";
      const publicAiKey = process.env.PUBLICAI_API_KEY || "";
      const llamaModel = process.env.LLAMA_MODEL || "meta-llama/llama-4-scout";
      const publicAiModel = process.env.PUBLICAI_MODEL || "swiss-ai/apertus-v1.5-8b";
      const providerMessages = messages.map(message => {
        if (!Array.isArray(message.content)) return { role:message.role, content:message.content };
        const parts = message.content.map(part => {
          if (part.type === "text") return { type:"text", text:part.text || "" };
          if (part.type === "image_url") return { type:"image_url", image_url:{ url:part.image_url.url } };
          return null;
        }).filter(Boolean);
        return { role:message.role, content:parts };
      });

      let providerAnswer = "";
      let providerErrors = [];
      if (llamaKey) {
        try {
          providerAnswer = await providerChat({
            hostname:"openrouter.ai",
            endpoint:"/api/v1/chat/completions",
            apiKey:llamaKey,
            model:llamaModel,
            messages:providerMessages
          });
        } catch (error) {
          providerErrors.push(`Llama (OpenRouter): ${error.message}`);
          console.warn("Llama provider failed:", error.message);
        }
      }

      // Public AI is used as a text fallback. Image requests stay on a vision model.
      if (!providerAnswer && !images.length && publicAiKey) {
        try {
          providerAnswer = await providerChat({
            hostname:"api.publicai.co",
            endpoint:"/v1/chat/completions",
            apiKey:publicAiKey,
            model:publicAiModel,
            messages:providerMessages,
            userAgent:"DD-AI-USER/1.0"
          });
        } catch (error) {
          providerErrors.push(`Public AI: ${error.message}`);
          console.warn("Public AI provider failed:", error.message);
        }
      }

      if (!providerAnswer) {
        if (images.length && !llamaKey) {
          return send(res, 503, { error:"Image vision needs OPENROUTER_API_KEY. Add your Llama vision provider key to .env and restart." });
        }
        if (!llamaKey && !publicAiKey) {
          return send(res, 503, { error:"No AI provider is configured. Add OPENROUTER_API_KEY and/or PUBLICAI_API_KEY to .env, then restart." });
        }
        return send(res, 502, { error:providerErrors.join(" | ") || "AI providers could not return an answer. Please try again." });
      }
      const data = { answer:providerAnswer };

      const answer = String(data?.answer || "")
        .replace(/<\|[^|]*\|>/g, "")
        .replace(/\[citation:\s*\d+\]/gi, "")
        .replace(/\s+\[\d+\](?=\s|$)/g, "")
        .replace(/[ \t]{2,}/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
      if (!answer) return send(res, 502, { error:"The AI did not return an answer. Please try again." });
      return send(res, 200, { answer, credits:{ remaining:"∞", total:"∞", resetAt:null } });
    } catch (err) {
      console.error("Chat API error:", err);
      return send(res, 500, { error:err.message || "The chat request could not be processed. Please try again." });
    }
  }

  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); return res.end("Method Not Allowed"); }
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === "/") pathname = "/index.html";
  const target = path.normalize(path.join(PUBLIC, pathname));
  if (!target.startsWith(PUBLIC)) { res.writeHead(403); return res.end("Forbidden"); }
  fs.readFile(target, (err, data) => {
    if (err) { res.writeHead(404); return res.end("Not Found"); }
    res.writeHead(200, { "Content-Type":MIME[path.extname(target)] || "application/octet-stream", "Cache-Control":pathname.includes("assets/") ? "public, max-age=86400" : "no-cache" });
    if (req.method === "HEAD") return res.end();
    res.end(data);
  });
});

const port = Number(process.env.PORT || 3000);
server.listen(port, "0.0.0.0", () => {
  console.log(`AUREX AI is running at http://127.0.0.1:${port}`);
});
