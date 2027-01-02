(()=>{const $=s=>document.querySelector(s),msg=$('#login-msg'),LS=localStorage,next=new URLSearchParams(location.search).get('next');
const views=['login-form','signup-form','forgot-form','code-form'];let pending={};
const show=(id,title)=>{views.forEach(v=>$('#'+v).hidden=v!==id);$('#auth-title').textContent=title;msg.textContent='';$('#forgot-link').hidden=id!=='login-form';
$('#tab-in').className='btn '+(id==='signup-form'?'btn-ghost':'btn-primary');$('#tab-up').className='btn '+(id==='signup-form'?'btn-primary':'btn-ghost')};
$('#tab-in').onclick=()=>show('login-form','Welcome back');$('#tab-up').onclick=()=>show('signup-form','Join Prismforge');if(location.hash==='#signup')$('#tab-up').onclick();
$('#forgot-link a').onclick=e=>{e.preventDefault();show('forgot-form','Reset password')};
fetch('/api/config').then(r=>r.json()).then(c=>{$('#sms-choice').hidden=!c.smsReset}).catch(()=>{});
const go=u=>location.href=next&&/^[a-z-]+\.html/.test(next)?next:u.role==='ADMIN'?'admin.html':u.role==='ORGANIZER'?'organizer.html':'dashboard.html';
const signedIn=d=>{LS.setItem('prismforge_token',d.token);go(d.user)};
async function post(url,body){const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),d=await r.json().catch(()=>({}));
if(!r.ok&&!d.needsVerification)throw Error(d.error||'Something went wrong ('+r.status+')');return d}
function code(kind,email,password){pending={kind,email,password};show('code-form',kind==='reset'?'Set a new password':'Confirm your email');$('#newpw').hidden=kind!=='reset';$('#newpw input').required=kind==='reset';$('#code-form').reset();
msg.textContent=kind==='reset'?'If that account exists, a 6-digit code is on its way.':'We sent a 6-digit code to '+email+'. Check your spam folder too.'}
const on=(id,fn)=>$('#'+id).addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget,b=f.querySelector('button:not([type])'),old=b.textContent;b.disabled=true;b.textContent='Please wait…';msg.textContent='';
try{await fn(Object.fromEntries(new FormData(f)))}catch(x){msg.textContent=x instanceof TypeError?'Cannot reach the server. Check your internet.':x.message}b.disabled=false;b.textContent=old});
const enter=(url,data)=>post(url,data).then(d=>d.needsVerification?code('verify',d.email,data.password):signedIn(d));
on('login-form',d=>enter('/api/auth/login',d));on('signup-form',d=>enter('/api/auth/register',d));
on('forgot-form',async d=>{await post('/api/auth/forgot',d);code('reset',d.email)});
on('code-form',async d=>{if(pending.kind==='verify')return signedIn(await post('/api/auth/verify',{email:pending.email,password:pending.password,code:d.code}));
await post('/api/auth/reset',{email:pending.email,code:d.code,password:d.password});show('login-form','Welcome back');msg.textContent='Password changed. Sign in with your new password.'});
$('#resend').onclick=async()=>{try{await post(pending.kind==='reset'?'/api/auth/forgot':'/api/auth/resend',{email:pending.email});msg.textContent='A new code was requested. Codes can be sent once a minute.'}catch(x){msg.textContent=x.message}};
})();
