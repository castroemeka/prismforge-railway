(()=>{const T=localStorage.prismforge_token,tb=document.getElementById('a-org');if(!T||!tb)return;
const H={Authorization:'Bearer '+T,'Content-Type':'application/json'};
async function remove(o){if(!confirm('Delete '+o.email+'? Their events and contests are taken down. This cannot be undone.'))return;const password=prompt('Enter your admin password to confirm');if(!password)return;
const send=force=>fetch('/api/admin/organizers/'+o.id+'/delete',{method:'POST',headers:H,body:JSON.stringify({password,force})});
let r=await send(false),d=await r.json().catch(()=>({}));if(d.unpaid&&confirm(d.error+' Delete anyway? You will need to pay them outside the site.')){r=await send(true);d=await r.json().catch(()=>({}))}
if(!r.ok)alert(d.error||'Could not delete');load()}
async function load(){const r=await fetch('/api/admin/organizers',{headers:H});if(!r.ok)return;tb.textContent='';
for(const o of (await r.json()).organizers){const tr=tb.insertRow();for(const t of [o.name,o.email,new Date(o.createdAt).toLocaleDateString()])tr.insertCell().textContent=t;
const b=document.createElement('button');b.className='btn btn-ghost';b.textContent='Delete account';b.onclick=()=>remove(o);tr.insertCell().append(b)}}
load()})();
