
(()=>{
const T=localStorage.prismforge_token;if(!T){location.href='login.html?next=create-contest.html';return}
const $=id=>document.getElementById(id),KEY='pf_contest_draft';
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let people=[],banner='',photo='',editing=-1,done=false;
$('styles').innerHTML=[['Prestige','Classic ranked list'],['Crest','Podium for the top three'],['Spotlight','Leader shown large'],['Champion','Progress bars vs leader'],['Headline','Live ticker of standings']].map(([n,d])=>`<label class="cc-check"><input type="radio" name="rs" value="${n}"${n==='Spotlight'?' checked':''}><span>${n}<small>${d}</small></span></label>`).join('');
$('ttext').innerHTML=window.PF?.TERMS||'';
const say=m=>$('msg').textContent=m;
const dirty=()=>{if(!done)$('status').textContent='Not saved yet'};
const img=(el,src)=>{el.hidden=!src;src?el.src=src:el.removeAttribute('src')};
const sync=()=>{const s=$('title').value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');$('slug').textContent=(s||'your-contest-name')+'.yourdomain.com';$('styles').hidden=!$('show').checked;$('chars').textContent=$('bio').value.length+' / 160'};
function draw(){$('count').textContent=`${people.length} contestant${people.length===1?'':'s'} added`;
$('list').innerHTML=people.map((p,i)=>`<div class="cc-item"><span class="ph">${p.photoUrl?`<img src="${p.photoUrl.startsWith('data:image/jpeg;base64,')?esc(p.photoUrl):''}" alt="">`:esc(p.name[0])}</span><div><strong>${esc(p.name)}</strong><br><small class="cc-mut">${esc(p.bio)}</small></div><button type="button" class="btn btn-ghost" data-edit="${i}">Edit</button><button type="button" class="btn btn-ghost" data-del="${i}">Remove</button></div>`).join('')||'<p class="cc-mut">No contestants yet. Fill in the form and choose Save and add another.</p>'}
function clearPerson(){$('cname').value=$('bio').value=$('pfile').value='';photo='';editing=-1;$('pname').textContent='No file chosen';img($('pprev'),'');sync()}
function addPerson(){const name=$('cname').value.trim();if(name.length<2){say('Enter a contestant name with at least 2 characters.');$('cname').focus();return false}
if(editing<0&&people.length>=100){say('A contest can have up to 100 contestants.');return false}
const p={name,bio:$('bio').value.trim(),photoUrl:photo};editing<0?people.push(p):people[editing]=p;clearPerson();draw();dirty();say('');return true}
// Crop to the target shape and compress before upload
function pick(input,label,preview,maxMB,w,h,set){input.onchange=()=>{const f=input.files[0];if(!f)return;
if(!/^image\/(jpeg|png|webp)$/.test(f.type)||f.size>maxMB*1048576){input.value='';return say(`Choose a JPG, PNG or WebP image up to ${maxMB} MB.`)}
const rd=new FileReader();rd.onload=()=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas');c.width=w;c.height=h;const s=Math.max(w/im.width,h/im.height),x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,w,h);x.drawImage(im,(w-im.width*s)/2,(h-im.height*s)/2,im.width*s,im.height*s);let u=c.toDataURL('image/jpeg',.78);if(u.length>390000)u=c.toDataURL('image/jpeg',.5);set(u);img(preview,u);label.textContent=f.name;say('');dirty()};im.onerror=()=>say('That image could not be read.');im.src=rd.result};rd.readAsDataURL(f)}}
pick($('bfile'),$('bname'),$('bprev'),5,1280,720,u=>banner=u);
pick($('pfile'),$('pname'),$('pprev'),3,400,400,u=>photo=u);
document.addEventListener('input',e=>{if(e.target.closest('.cc-grid')&&e.target.type!=='file'){sync();dirty()}});
$('contest').onsubmit=e=>e.preventDefault();
$('person').onsubmit=e=>{e.preventDefault();addPerson()};
$('terms').onclick=e=>{e.preventDefault();$('ttext').hidden=!$('ttext').hidden};
$('list').onclick=e=>{const b=e.target.closest('button');if(!b||done)return;
if(b.dataset.del!==undefined){const i=+b.dataset.del;people.splice(i,1);if(editing===i)clearPerson();else if(editing>i)editing--}
else{editing=+b.dataset.edit;const p=people[editing];$('cname').value=p.name;$('bio').value=p.bio;photo=p.photoUrl;img($('pprev'),photo);$('pname').textContent=photo?'Current photo':'No file chosen';sync();$('cname').focus()}
draw();dirty()};
const ids=['title','price','start','end','desc'];
const style=()=>document.querySelector('[name=rs]:checked').value;
$('save').onclick=()=>{try{localStorage.setItem(KEY,JSON.stringify({f:ids.map(i=>$(i).value),show:$('show').checked,rs:style(),banner,people}));$('status').textContent='Draft saved'}catch{say('The draft is too large for this browser. Remove some images and try again.')}};
$('publish').onclick=async()=>{
if(($('cname').value.trim()||$('bio').value.trim()||photo)&&!addPerson())return;
const title=$('title').value.trim(),price=+$('price').value,s=new Date($('start').value),en=new Date($('end').value);
const bad=title.length<3?['title','Enter a contest name with at least 3 characters.']:!Number.isInteger(price)||price<10||price>100000?['price','Vote price must be a whole amount from ₦10 to ₦100,000.']:isNaN(s)?['start','Choose a start date and time.']:isNaN(en)||en<=s||en<=Date.now()?['end','Choose an end date after the start date and later than now.']:people.length<2?['cname','Add at least 2 contestants.']:!$('agree').checked?['agree','Accept the Terms and service charge to publish.']:null;
if(bad){say(bad[1]);$(bad[0]).focus();return}
$('publish').disabled=true;say('Publishing…');
try{const body={title,pricePerVote:price,startsAt:s.toISOString(),endsAt:en.toISOString(),description:$('desc').value.trim(),liveRanking:$('show').checked,rankingStyle:style(),draft:false,acceptedTerms:true,categories:[{name:'Contestants',description:'',contestants:people}]};if(banner)body.banner=banner;
const r=await fetch('/api/voting',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+T},body:JSON.stringify(body)}),d=await r.json().catch(()=>({}));
if(r.status===401){$('save').onclick();location.href='login.html?next=create-contest.html';return}
if(!r.ok)throw Error(r.status===403?'Log in with an organizer account to publish.':d.error||'Could not publish. Try again.');
done=true;localStorage.removeItem(KEY);$('status').textContent='Published';document.querySelectorAll('.cc-grid input,.cc-grid textarea,.cc-grid button').forEach(x=>x.disabled=true);
$('msg').innerHTML=`Contest published. <a class="text-link" href="contest.html?slug=${encodeURIComponent(d.contest.slug)}">View your contest page</a>`}
catch(x){say(x.message);$('publish').disabled=false}};
try{const d=JSON.parse(localStorage.getItem(KEY));if(d){ids.forEach((i,n)=>$(i).value=d.f[n]);$('show').checked=d.show;const r=document.querySelector(`[name=rs][value="${d.rs}"]`);if(r)r.checked=true;banner=d.banner||'';if(banner.startsWith('data:image/jpeg')){img($('bprev'),banner);$('bname').textContent='Saved banner'}people=d.people||[];$('status').textContent='Draft saved'}}catch{}
sync();draw();
})();

