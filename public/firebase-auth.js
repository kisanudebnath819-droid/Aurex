import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, OAuthProvider, signInWithPopup, signInWithRedirect, signInWithCredential, getRedirectResult, onAuthStateChanged, setPersistence, browserLocalPersistence, signInAnonymously, signInWithCustomToken, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyDzWZRSrWYeKrrpBPrrgK1vlHxwg4Um-kY",
  authDomain: "aurexai-2026.firebaseapp.com",
  projectId: "aurexai-2026",
  storageBucket: "aurexai-2026.firebasestorage.app",
  messagingSenderId: "960661765782",
  appId: "1:960661765782:web:3f720d8cedf0267342ccb7",
  measurementId: "G-5F6FLRW027"
};
const app=initializeApp(firebaseConfig), auth=getAuth(app);
const gate=document.getElementById("ddaiAuthGate");
const home=document.getElementById("ddaiLoginHome"), emailScreen=document.getElementById("ddaiLoginFormScreen"), otpScreen=document.getElementById("ddaiOtpScreen");
const emailForm=document.getElementById("ddaiEmailForm"), emailInput=document.getElementById("ddaiEmail");
const otpForm=document.getElementById("ddaiOtpForm"), otpInput=document.getElementById("ddaiOtpCode");
const message=document.getElementById("ddaiAuthMessage"), otpMessage=document.getElementById("ddaiOtpMessage");
let pendingEmail="";
// Keep a successful popup sign-in authoritative while Firebase emits its initial
// null auth-state callback. That callback must never reopen the login gate.
let ddaiSignInCompleted=false;
let ddaiSignedInUser=null;
function show(screen){
  if(screen===otpScreen){home.hidden=true;emailScreen.hidden=false;otpScreen.hidden=false;return;}
  [home,emailScreen,otpScreen].forEach(s=>{if(s)s.hidden=s!==screen;});
}
function say(el,text,kind=""){if(!el)return;el.textContent=text;const base=el.id==="ddaiOtpMessage"?"ddai-otp-status":"ddai-auth-message";el.className=base+(kind?" "+kind:"");}
function busy(v){
  gate.querySelectorAll("button,input").forEach(el=>el.disabled=v);
  let overlay=document.getElementById("ddaiLoginLoadingRing");
  if(v && !overlay){
    overlay=document.createElement("div");
    overlay.id="ddaiLoginLoadingRing";
    overlay.className="ddai-login-ring-overlay";
    overlay.setAttribute("role","status");
    overlay.setAttribute("aria-label","Signing in");
    overlay.innerHTML='<span class="ddai-login-ring"></span>';
    gate.appendChild(overlay);
  }else if(!v && overlay){overlay.remove();}
}
function err(e){const m={"auth/unauthorized-domain":"This address is not authorized in Firebase. Add 127.0.0.1 to Firebase Authentication → Settings → Authorized domains, or open localhost:3000.","auth/invalid-custom-token":"Firebase Admin credentials are not configured correctly.","auth/operation-not-allowed":"Enable this sign-in method in Firebase Console → Authentication → Sign-in method."};return m[e?.code]||e?.message||"Could not continue. Please try again.";}
function enterLocalGuest(){
  window.__DDAI_DEMO_MODE=true;
  try{localStorage.removeItem("ddai_device_connected");localStorage.setItem("ddai_guest_session","yes");}catch(_){}
  gate.hidden=true;gate.style.display="none";
  document.body.classList.remove("ddai-auth-required","device-connect-open","voice-open");
  document.body.classList.add("ddai-demo-session");
  window.dispatchEvent(new CustomEvent("ddai-auth-ready",{detail:{uid:"guest-local-"+Date.now(),email:"",displayName:"GUEST",isDemo:true}}));
}
function completeSignIn(user){if(!user)return;ddaiSignInCompleted=true;ddaiSignedInUser=user;gate.hidden=true;gate.style.display="none";document.body.classList.remove("ddai-auth-required");window.dispatchEvent(new CustomEvent("ddai-auth-ready",{detail:{uid:user.uid,email:user.email||"",phoneNumber:user.phoneNumber||"",displayName:user.displayName||user.email||"GUEST",photoURL:user.photoURL||""}}));}
async function api(path,body){const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.error||"Request failed. Please try again.");return data;}
async function google(){
  if (window.AurexNative && typeof window.AurexNative.signIn === "function") {
    busy(true);
    const hm=document.getElementById("ddaiHomeAuthMessage")||message;
    say(hm,"Choose your Google account…");
    window.__aurexNativeGoogleSuccess = async (raw) => {
      try {
        const data = JSON.parse(raw);
        const credential = GoogleAuthProvider.credential(data.idToken);
        const result = await signInWithCredential(auth, credential);
        completeSignIn(result.user);
      } catch (e) { console.error("Native Google credential exchange failed", e); say(hm, err(e), "error"); busy(false); }
    };
    window.__aurexNativeGoogleError = (error) => { say(hm, error || "Google sign-in cancelled.", "error"); busy(false); };
    try { window.AurexNative.signIn(); } catch (e) { say(hm, e.message || "Native Google sign-in unavailable.", "error"); busy(false); }
    return;
  }
  busy(true);
  const hm=document.getElementById("ddaiHomeAuthMessage")||message;
  say(hm,"Connecting securely…");
  const provider=new GoogleAuthProvider();
  provider.setCustomParameters({prompt:"select_account"});
  try{
    await setPersistence(auth,browserLocalPersistence);
    // Prefer a popup on Android Chrome: it completes in the same page and avoids
    // the redirect/session-storage handoff that can return to the login screen.
    // If the browser blocks popups (or is an embedded WebView), fall back to redirect.
    try{
      const result=await signInWithPopup(auth,provider);
      completeSignIn(result.user);
      return;
    }catch(popupError){
      const code=popupError?.code||"";
      const canFallback=["auth/popup-blocked","auth/popup-closed-by-user","auth/cancelled-popup-request","auth/operation-not-supported-in-this-environment","auth/web-storage-unsupported"].includes(code);
      if(!canFallback) throw popupError;
      say(hm,"Opening Google sign-in…");
      try{sessionStorage.setItem("ddai_google_redirect_pending","yes");}catch(_){}
      await signInWithRedirect(auth,provider);
    }
  }catch(e){
    console.error("DD AI Google sign-in failed",e);
    say(hm,err(e),"error");
    busy(false);
  }
}

async function apple(){
  busy(true);
  const hm=document.getElementById("ddaiHomeAuthMessage")||message;
  say(hm,"Connecting securely to Apple…");
  const provider=new OAuthProvider("apple.com");
  provider.addScope("email");
  provider.addScope("name");
  try{
    await setPersistence(auth,browserLocalPersistence);
    try{
      const result=await signInWithPopup(auth,provider);
      completeSignIn(result.user);
      return;
    }catch(popupError){
      const code=popupError?.code||"";
      const canFallback=["auth/popup-blocked","auth/popup-closed-by-user","auth/cancelled-popup-request","auth/operation-not-supported-in-this-environment","auth/web-storage-unsupported"].includes(code);
      if(!canFallback)throw popupError;
      say(hm,"Opening Apple sign-in…");
      await signInWithRedirect(auth,provider);
    }
  }catch(e){
    console.error("DD AI Apple sign-in failed",e);
    say(hm,err(e),"error");
    busy(false);
  }
}
async function guest(){busy(true);const hm=document.getElementById("ddaiHomeAuthMessage")||message;say(hm,"Starting guest session…");try{await setPersistence(auth,browserLocalPersistence);const result=await signInAnonymously(auth);completeSignIn(result.user);}catch(e){console.warn("Firebase anonymous sign-in unavailable; opening local guest chat:",e);say(hm,"Opening guest chat…");enterLocalGuest();}}
document.getElementById("ddaiEmailLogin").addEventListener("click",()=>{say(message,"");show(emailScreen);});
document.getElementById("ddaiBackHome").addEventListener("click",()=>{say(message,"");show(home);});
document.getElementById("ddaiGoogleLogin").addEventListener("click",google);
document.getElementById("ddaiAppleLogin").addEventListener("click",apple);
document.getElementById("ddaiGoogleLogin2").addEventListener("click",google);
document.getElementById("ddaiGuestLogin").addEventListener("click",guest);
const otpCells=[otpInput];
const resendButton=document.getElementById("ddaiResendOtp");
const otpSubmit=document.getElementById("ddaiOtpSubmit");
let otpResendTimer=null,otpResendLeft=0;
function otpStatus(text,kind=""){say(otpMessage,text,kind);}
function syncOtp(){otpInput.value=otpInput.value.replace(/\D/g,"").slice(0,8);}
otpInput.addEventListener("input",()=>{syncOtp();otpStatus("");});
otpInput.addEventListener("paste",()=>setTimeout(syncOtp,0));
const otpCopyButton=document.getElementById("ddaiOtpCopy");
otpCopyButton?.addEventListener("click",async()=>{
  const code=otpInput.value.trim();
  if(!/^[0-9]{8}$/.test(code)){otpStatus("Enter the 8-digit code first, then copy it.","error");return;}
  try{
    await navigator.clipboard.writeText(code);
    otpCopyButton.textContent="Copied";
    setTimeout(()=>{otpCopyButton.textContent="Copy code";},1400);
  }catch(e){otpStatus("Clipboard access is unavailable on this connection.","error");}
});
function startOtpCountdown(seconds=45){
  clearInterval(otpResendTimer);otpResendLeft=seconds;resendButton.disabled=true;
  const tick=()=>{resendButton.textContent=otpResendLeft>0?`Didn't receive a code? Resend (${otpResendLeft})`:"Didn't receive a code? Resend";if(otpResendLeft<=0){resendButton.disabled=false;clearInterval(otpResendTimer);return;}otpResendLeft--;};
  tick();otpResendTimer=setInterval(tick,1000);
}
emailForm.addEventListener("submit",async e=>{
  e.preventDefault();pendingEmail=emailInput.value.trim().toLowerCase();
  if(!emailInput.checkValidity()){emailInput.reportValidity();return;}
  busy(true);say(message,"Sending a verification code to your email…");
  try{
    await api("/api/auth/send-otp",{email:pendingEmail});
    document.getElementById("ddaiOtpHint").textContent=pendingEmail;
    otpCells.forEach(c=>c.value="");otpInput.value="";
    otpStatus("");show(otpScreen);startOtpCountdown(45);
    setTimeout(()=>otpCells[0]?.focus(),100);
  }catch(error){say(message,error.message,"error");}
  finally{busy(false);}
});
async function resend(){
  if(!pendingEmail||resendButton.disabled)return;
  resendButton.disabled=true;otpStatus("Sending a new code…");
  try{await api("/api/auth/send-otp",{email:pendingEmail});otpStatus("A new verification code has been sent.","success");otpCells.forEach(c=>c.value="");syncOtp();startOtpCountdown(45);otpCells[0]?.focus();}
  catch(e){otpStatus(e.message,"error");resendButton.disabled=false;}
}
resendButton.addEventListener("click",resend);
otpForm.addEventListener("submit",async e=>{
  e.preventDefault();syncOtp();const code=otpInput.value.trim();
  if(!/^\d{8}$/.test(code)){otpStatus("Enter the 8-digit code.","error");return;}
  otpSubmit.disabled=true;otpSubmit.classList.add("is-loading");otpStatus("");
  try{
    const result=await api("/api/auth/verify-otp",{email:pendingEmail,code});
    otpStatus("✓ Success","success");
    await new Promise(resolve=>setTimeout(resolve,450));
    await setPersistence(auth,browserLocalPersistence);
    await signInWithCustomToken(auth,result.customToken);
  }catch(error){
    const msg=error.message||"";
    otpStatus(err(error),"error");
    otpSubmit.disabled=false;otpSubmit.classList.remove("is-loading");
    otpCells.forEach(c=>c.value="");syncOtp();otpCells[0]?.focus();
  }
});
document.getElementById("ddaiBackEmail").addEventListener("click",()=>{
  clearInterval(otpResendTimer);otpSubmit.disabled=false;otpSubmit.classList.remove("is-loading");show(emailScreen);
});
// Resolve the redirect result BEFORE deciding that the visitor is signed out.
// Firebase can emit an initial null auth-state while the Google redirect result
// is still being restored. Waiting here prevents the login gate flashing back.
const redirectRestore = getRedirectResult(auth).then(result=>{
  try{sessionStorage.removeItem("ddai_google_redirect_pending");}catch(_){}
  if(result && result.user){
    say(document.getElementById("ddaiHomeAuthMessage"),"Signed in. Opening your chat…","success");
    completeSignIn(result.user);
  }
  return true;
}).catch(e=>{
  try{sessionStorage.removeItem("ddai_google_redirect_pending");}catch(_){}
  const homeMessage=document.getElementById("ddaiHomeAuthMessage");
  console.error("AUREX AI Google redirect restore failed",e);
  say(homeMessage||message,err(e),"error");
  busy(false);
  return true;
});
onAuthStateChanged(auth,user=>{
  redirectRestore.then(()=>{
    if(window.__DDAI_DEMO_MODE){gate.hidden=true;gate.style.display="none";document.body.classList.remove("ddai-auth-required");return;}
    const activeUser=user||auth.currentUser||ddaiSignedInUser;
    if(activeUser){completeSignIn(activeUser);return;}
    // A popup can complete before the first null observer callback is delivered.
    // Do not let that stale callback put the login screen back over the chat.
    if(ddaiSignInCompleted)return;
    gate.hidden=false;gate.style.display="";
    document.body.classList.add("ddai-auth-required");
    show(home);busy(false);
  });
});
window.DDAuth={auth,signOut:()=>signOut(auth),get currentUser(){return auth.currentUser;}};
