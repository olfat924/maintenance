/* صيانة الفروع — تطبيق ويب يعمل على الجوال (PWA) مع Supabase */
{
const CFG = window.APP_CONFIG || {};
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ST = {new:['جديد','var(--red)'],assigned:['مُسند لفني','var(--sl)'],progress:['قيد التنفيذ','var(--amb)'],parts:['بانتظار قطع','#6b7280'],done:['مكتمل','var(--grn)']};
const PR = {urgent:['عاجل',1],high:['مهم',3],normal:['عادي',7]};
const CAT = ['كهرباء','سباكة','تكييف','نجارة وأبواب','أجهزة ومعدات','نظافة','أخرى'];
const ROLE = {owner:'المدير',supervisor:'مشرف',tech:'فني',employee:'موظف فرع'};
const KIND = {report:'صورة البلاغ',work:'صورة التنفيذ',inv:'فاتورة'};
const IC = {home:'<path d="M3 11l9-7 9 7v9h-6v-6H9v6H3z"/>',new:'<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',team:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-4 3.4-6 6.5-6s5.7 2 6.5 6M16 4.5a3.5 3.5 0 010 7M18 14c2 .7 3.2 2.6 3.5 6"/>',mine:'<path d="M5 4h14v16H5zM9 9h6M9 13h6M9 17h3"/>',all:'<path d="M4 6h16M4 12h16M4 18h16"/>'};
const NAV = {owner:[['home','اللوحة'],['all','الطلبات'],['new','طلب جديد'],['team','الفريق']],supervisor:[['home','اللوحة'],['all','الطلبات'],['new','طلب جديد'],['team','الفريق']],tech:[['mine','مهامي'],['all','كل الطلبات'],['new','طلب جديد']],employee:[['mine','طلباتي'],['new','طلب جديد']]};
const S = {sb:null,session:null,me:null,profiles:{},branches:[],tickets:[],costs:[],view:null,screen:null,open:null,detail:null,arm:null,photo:null,urls:{},busyUp:false,authTab:'in'};

const toast = m => {const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>t.hidden=true,3000)};
const fmt = new Intl.DateTimeFormat('ar-SA-u-ca-gregory',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
const rtf = new Intl.RelativeTimeFormat('ar',{numeric:'auto'});
const ms = d => new Date(d).getTime();
function ago(d){const s=(Date.now()-ms(d))/1000;if(s<60)return 'الآن';if(s<3600)return rtf.format(-Math.round(s/60),'minute');if(s<86400)return rtf.format(-Math.round(s/3600),'hour');return rtf.format(-Math.round(s/86400),'day')}
const money = n => new Intl.NumberFormat('ar-SA',{style:'currency',currency:'SAR',maximumFractionDigits:2}).format(n||0);
const late = t => t.status!=='done' && Date.now()-ms(t.created_at) > (PR[t.pri]||PR.normal)[1]*864e5;
const role = () => S.me?.status==='active' ? S.me.role : null;
const boss = () => ['owner','supervisor'].includes(role());
const nm = id => !id ? '—' : id===S.me?.id ? 'أنت' : (S.profiles[id]?.full_name || 'عضو');
const techs = () => Object.values(S.profiles).filter(p=>p.role==='tech'&&p.status==='active');
const costOf = id => S.costs.filter(c=>c.ticket_id===id).reduce((s,c)=>s+(+c.amount||0),0);
const digits = s => String(s||'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\D/g,'');
function phoneId(p){let d=digits(p);if(d.startsWith('00'))d=d.slice(2);if(d.startsWith('05')&&d.length===10)d='966'+d.slice(1);else if(d.startsWith('5')&&d.length===9)d='966'+d;return d}
const emailOf = p => phoneId(p)+'@users.maint-app.com';
const errMsg = e => {const m=(e?.message||'')+'';if(/Invalid login/i.test(m))return 'رقم الجوال أو كلمة المرور غير صحيحة';if(/already registered|already been registered/i.test(m))return 'هذا الرقم مسجّل من قبل، جرّب تسجيل الدخول';if(/Password should/i.test(m))return 'كلمة المرور لازم 6 أحرف على الأقل';if(/fetch|network/i.test(m))return 'ما فيه اتصال بالإنترنت';return m||'صار خطأ، حاول مرة ثانية'};

/* ---------- start ---------- */
async function boot(){
  if(!CFG.url||!CFG.key||!window.supabase){$('#view').innerHTML='<p class="empty">التطبيق غير مُعدّ بعد: ضع رابط Supabase والمفتاح في ملف config.js.</p>';return}
  S.sb = window.supabase.createClient(CFG.url, CFG.key, {auth:{persistSession:true,autoRefreshToken:true}});
  S.sb.auth.onAuthStateChange((ev,session)=>{const was=S.session?.user?.id;S.session=session;if(ev==='SIGNED_OUT'||(session?.user?.id!==was))start()});
  const {data} = await S.sb.auth.getSession();S.session=data.session;start();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&role())load()});
}

async function start(){
  $('#out').hidden=!S.session;
  if(!S.session){S.me=null;S.screen='auth';stopLive();authScreen();return}
  const {data,error}=await S.sb.from('profiles').select('*').eq('id',S.session.user.id).maybeSingle();
  if(error){$('#view').innerHTML=`<p class="empty">${esc(errMsg(error))}</p><button class="btn" data-act="retry">إعادة المحاولة</button>`;return}
  S.me=data;
  if(!role()){S.screen='wait';waitScreen();return}
  await load();live();
}

async function load(){
  const sb=S.sb;
  const [p,b,t,c]=await Promise.all([
    sb.from('profiles').select('id,full_name,phone,role,branch,status,created_at').order('created_at'),
    sb.from('branches').select('id,name').order('name'),
    sb.from('tickets').select('*').order('created_at',{ascending:false}).limit(1000),
    sb.from('costs').select('ticket_id,amount,at').limit(10000)
  ]);
  const err=p.error||b.error||t.error||c.error;
  if(err){toast(errMsg(err));if(!S.tickets.length&&S.screen!=='app')$('#view').innerHTML=`<p class="empty">${esc(errMsg(err))}</p><button class="btn" data-act="retry">إعادة المحاولة</button>`;return}
  S.profiles={};p.data.forEach(x=>S.profiles[x.id]=x);
  if(S.profiles[S.me.id])S.me=S.profiles[S.me.id];
  if(!role()){S.screen=null;start();return}
  S.branches=b.data;S.tickets=t.data;S.costs=c.data;
  fillBranches();
  if(S.screen!=='app'||!NAV[role()].some(n=>n[0]===S.view)){S.screen='app';S.view=NAV[role()][0][0];buildView()}else refresh();
  if(S.open)loadDetail();
}

let ch=null,tm=null;
function live(){stopLive();const sched=()=>{clearTimeout(tm);tm=setTimeout(load,500)};const det=p=>{const id=p.new?.ticket_id||p.old?.ticket_id;if(S.open&&(!id||id===S.open))loadDetail()};
  ch=S.sb.channel('maint').on('postgres_changes',{event:'*',schema:'public',table:'tickets'},sched).on('postgres_changes',{event:'*',schema:'public',table:'costs'},p=>{sched();det(p)})
   .on('postgres_changes',{event:'*',schema:'public',table:'profiles'},sched).on('postgres_changes',{event:'*',schema:'public',table:'branches'},sched)
   .on('postgres_changes',{event:'*',schema:'public',table:'ticket_events'},det).on('postgres_changes',{event:'*',schema:'public',table:'files'},det).subscribe()}
function stopLive(){if(ch){S.sb.removeChannel(ch);ch=null}}

/* ---------- auth ---------- */
async function authScreen(){
  $('#nav').innerHTML='';$('#who').textContent='';
  let brs=[];try{const r=await S.sb.from('branches').select('name').order('name');brs=r.data||[]}catch(e){}
  S.branches=brs;fillBranches();
  const v=$('#view'),inTab=S.authTab==='in';
  v.innerHTML=`<div class="auth"><img src="logo.png" alt="حلويات الفت" style="display:block;width:170px;max-width:60%;height:auto;margin:8px auto 22px"><div class="tabs" role="tablist"><button role="tab" aria-selected="${inTab}" data-act="atab" data-t="in">تسجيل الدخول</button><button role="tab" aria-selected="${!inTab}" data-act="atab" data-t="up">حساب جديد</button></div>
  ${inTab?`<form class="form" id="inF"><label>رقم الجوال<input name="phone" type="tel" inputmode="tel" autocomplete="username" required placeholder="05xxxxxxxx"></label><label>كلمة المرور<input name="pw" type="password" autocomplete="current-password" required></label><p class="err" id="aerr"></p><button class="btn red">دخول</button><p class="sub">نسيت كلمة المرور؟ كلّم المدير يغيّرها لك.</p></form>`
  :`<form class="form" id="upF"><label>الاسم<input name="name" required maxlength="40" autocomplete="name" placeholder="الاسم الأول والأخير"></label><label>رقم الجوال<input name="phone" type="tel" inputmode="tel" autocomplete="username" required placeholder="05xxxxxxxx"></label><label>كلمة المرور<input name="pw" type="password" autocomplete="new-password" required minlength="6" placeholder="6 أحرف أو أرقام على الأقل"></label>
   <div><b style="font-size:14px">دورك</b><div class="seg" style="margin-top:6px">${['employee','tech','supervisor'].map((k,i)=>`<label><input type="radio" name="role" value="${k}"${i?'':' checked'}><span>${ROLE[k]}</span></label>`).join('')}</div></div>
   <label>الفرع <span class="sub" style="font-weight:400">(لموظف الفرع)</span><input name="branch" list="brl" maxlength="40" placeholder="اختر فرعك"></label>
   <p class="err" id="aerr"></p><button class="btn red">إنشاء الحساب</button><p class="sub">بعد التسجيل يوافق المدير على حسابك. أول حساب يتسجّل في التطبيق يصير هو المدير.</p></form>`}</div>`;
}

function waitScreen(){
  $('#nav').innerHTML='';$('#who').textContent='';
  const m=S.me;
  $('#view').innerHTML=m?.status==='disabled'
   ?`<div class="h"><div><h2>الحساب موقوف</h2><p class="sub">تواصل مع المدير لتفعيل حسابك.</p></div></div>`
   :`<div class="h"><div><h2>حسابك بانتظار الموافقة</h2><p class="sub">سجّلت كـ «${esc(ROLE[m?.role]||'')}»${m?.branch?' في فرع '+esc(m.branch):''}. أول ما يوافق المدير يفتح لك التطبيق.</p></div></div><button class="btn" data-act="retry">تحقّق الآن</button>`;
}

/* ---------- app views ---------- */
function buildNav(){const r=role();$('#nav').innerHTML=NAV[r].map(([k,l])=>`<button data-nav="${k}"${S.view===k?' aria-current="page"':''}><svg viewBox="0 0 24 24">${IC[k]}</svg>${l}</button>`).join('');$('#who').textContent=S.me.full_name+' · '+ROLE[r]}

function tip(){if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)return '';let off=false;try{off=localStorage.getItem('mt-tip')==='1'}catch(e){}if(off)return '';
  const ios=/iphone|ipad|ipod/i.test(navigator.userAgent);
  return `<div class="tip" id="tip"><p><b>ثبّت التطبيق على جوالك:</b> ${ios?'افتح الرابط في Safari ← زر المشاركة ⬆️ ← «إضافة إلى الشاشة الرئيسية».':'من Chrome: القائمة ⋮ ← «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».'}</p><button data-act="tipx" aria-label="إخفاء">×</button></div>`}

function card(t){const s=ST[t.status]||ST.new,c=costOf(t.id);return `<button class="tk" style="--c:${s[1]}" data-open="${t.id}"><span class="top"><span class="pill">${s[0]}</span>${late(t)?'<span class="late">متأخر</span>':''}${t.pri==='urgent'?'<span class="pr-urgent">عاجل</span>':''}</span><b>${esc(t.asset)}</b><span class="meta">#${t.id} · ${esc(t.branch||'بدون فرع')} · ${esc(t.cat)} · ${ago(t.created_at)}</span>${t.assignee||c?`<span class="meta">${t.assignee?'الفني: '+esc(nm(t.assignee)):''}${t.assignee&&c?' · ':''}${c?'التكلفة: '+money(c):''}</span>`:''}</button>`}
const listHTML=(a,msg)=>a.length?a.map(card).join(''):`<p class="empty">${msg}</p>`;

function buildView(){
  buildNav();const v=$('#view'),r=role();
  if(S.view==='new'){S.photo=null;
    v.innerHTML=`<div class="h"><div><h2>طلب صيانة جديد</h2><p class="sub">صف المشكلة باختصار، والصورة تساعد الفني كثير.</p></div></div>
    <form class="form" id="newF">
     <label>الفرع<input name="branch" list="brl" required maxlength="40" value="${esc(S.me.branch||'')}" placeholder="اختر الفرع"></label>
     <div><b style="font-size:14px">نوع العطل</b><div class="seg" style="margin-top:6px">${CAT.map((c,i)=>`<label><input type="radio" name="cat" value="${c}"${i?'':' checked'}><span>${c}</span></label>`).join('')}</div></div>
     <label>الجهاز أو الموقع<input name="asset" required maxlength="80" placeholder="مثال: مكيف صالة الاستقبال"></label>
     <label>وصف المشكلة<textarea name="desc" required maxlength="1500" placeholder="وش المشكلة؟ من متى؟"></textarea></label>
     <div><b style="font-size:14px">الأولوية</b><div class="seg" style="margin-top:6px">${['normal','high','urgent'].map(k=>`<label><input type="radio" name="pri" value="${k}"${k==='normal'?' checked':''}><span>${PR[k][0]} · ${PR[k][1]===1?'خلال يوم':PR[k][1]+' أيام'}</span></label>`).join('')}</div></div>
     <div class="photo"><label class="btn ghost" style="display:inline-flex;align-items:center">📷 إرفاق صورة<input type="file" id="ph" accept="image/*" hidden></label><img id="phv" alt="" hidden></div>
     <button class="btn red" id="sub">إرسال الطلب</button>
    </form>`;return}
  if(S.view==='team'){v.innerHTML=`<div class="h"><div><h2>الفريق والفروع</h2><p class="sub">${r==='owner'?'وافق على الحسابات الجديدة وحدد دور كل شخص.':'أعضاء الفريق وفروع الشركة.'}</p></div></div><div id="dyn"></div>
    <section class="blk"><h3>الفروع</h3><div class="chips" id="brs"></div><form class="row" id="brF" style="margin-top:10px"><input name="b" maxlength="40" placeholder="اسم فرع جديد" style="flex:1"><button class="btn">إضافة</button></form></section>
    <section class="blk"><h3>رابط التطبيق</h3><p class="sub" style="margin-bottom:8px">أرسل هذا الرابط لفريقك، وكل واحد يسوي حساب برقم جواله.</p><div class="row"><input readonly value="${esc(location.origin+location.pathname)}" style="flex:1" id="lnk"><button class="btn ghost" data-act="copy">نسخ</button></div></section>`;refresh();return}
  const filt=S.view==='home'||S.view==='all';
  v.innerHTML=`${tip()}<div class="h"><div><h2>${{home:'متابعة الصيانة',all:'كل الطلبات',mine:r==='tech'?'مهامي':'طلباتي'}[S.view]}</h2><p class="sub" id="hs"></p></div>${S.view==='mine'&&r==='employee'?'<button class="btn red" data-nav="new">+ طلب جديد</button>':''}</div>
   <div id="dash"></div>
   ${filt?`<div class="flt"><select id="fSt" aria-label="الحالة"><option value="open">المفتوحة</option><option value="late">المتأخرة</option>${Object.entries(ST).map(([k,[l]])=>`<option value="${k}">${l}</option>`).join('')}<option value="">الكل</option></select><select id="fBr" aria-label="الفرع"><option value="">كل الفروع</option></select><input id="fQ" type="search" placeholder="بحث برقم الطلب أو الجهاز"></div>`:''}
   <div class="list" id="list"></div>`;
  refresh();
}

function refresh(){
  const r=role(),v=S.view;
  buildNav();
  if(v==='new')return;
  if(v==='team'){teamDyn();return}
  const T=S.tickets,open=T.filter(t=>t.status!=='done');
  if(v==='home'){
    const lateN=open.filter(late).length,mon=new Date();mon.setDate(1);mon.setHours(0,0,0,0);const m0=mon.getTime();
    const byBr={};open.forEach(t=>{const k=t.branch||'بدون فرع';byBr[k]=(byBr[k]||0)+1});
    const byT={};techs().forEach(p=>byT[p.id]=0);open.forEach(t=>{if(t.assignee)byT[t.assignee]=(byT[t.assignee]||0)+1});
    const brOf={};T.forEach(t=>brOf[t.id]=t.branch||'بدون فرع');
    const cBr={};let monC=0;S.costs.forEach(c=>{if(ms(c.at)>=m0){const k=brOf[c.ticket_id]||'—';cBr[k]=(cBr[k]||0)+(+c.amount||0);monC+=(+c.amount||0)}});
    const bars=(o,lab,isM)=>{const e=Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,8),m=Math.max(1,...e.map(x=>x[1]));return e.length?e.map(([k,n])=>`<div class="bar${isM?' m':''}"><span>${esc(lab(k))}</span><i style="width:${n/m*100}%"></i><b>${isM?money(n):n}</b></div>`).join(''):'<p class="empty">لا يوجد</p>'};
    $('#hs').textContent=`${T.filter(t=>t.status==='done'&&t.done_at&&ms(t.done_at)>=m0).length} طلب اكتمل هذا الشهر`;
    $('#dash').innerHTML=`<div class="stats"><div><b>${open.length}</b><span>مفتوحة</span></div><div class="${T.some(t=>t.status==='new')?'hot':''}"><b>${T.filter(t=>t.status==='new').length}</b><span>جديدة بدون فني</span></div><div class="${lateN?'hot':''}"><b>${lateN}</b><span>متأخرة</span></div><div><b class="m">${money(monC)}</b><span>تكلفة الصيانة هذا الشهر</span></div></div>
     <div class="two"><div class="bars"><h3>المفتوح حسب الفرع</h3>${bars(byBr,x=>x)}</div><div class="bars"><h3>حمل الفنيين</h3>${bars(byT,nm)}</div><div class="bars"><h3>التكلفة حسب الفرع (هذا الشهر)</h3>${bars(cBr,x=>x,true)}</div></div>`;
  }
  if(v==='home'||v==='all'){
    const sel=$('#fBr'),cur=sel.value;sel.innerHTML='<option value="">كل الفروع</option>'+[...new Set([...S.branches.map(b=>b.name),...T.map(t=>t.branch).filter(Boolean)])].map(b=>`<option${b===cur?' selected':''}>${esc(b)}</option>`).join('');
    const st=$('#fSt').value,br=sel.value,q=$('#fQ').value.trim().toLowerCase();
    const a=T.filter(t=>(st===''||(st==='open'?t.status!=='done':st==='late'?late(t):t.status===st))&&(!br||t.branch===br)&&(!q||[t.id,t.asset,t.descr,t.branch].join(' ').toLowerCase().includes(q)));
    if(v==='all')$('#hs').textContent=`${open.length} طلب مفتوح`;
    $('#list').innerHTML=listHTML(a,'ما فيه طلبات بهذا الفلتر.');
  }
  if(v==='mine'){
    const mine=r==='tech'?T.filter(t=>t.assignee===S.me.id):T.filter(t=>t.created_by===S.me.id||(S.me.branch&&t.branch===S.me.branch));
    const o=mine.filter(t=>t.status!=='done'),d=mine.filter(t=>t.status==='done');
    $('#hs').textContent=`${o.length} مفتوح · ${d.length} مكتمل`;$('#dash').innerHTML='';
    $('#list').innerHTML=listHTML([...o,...d],r==='tech'?'ما عندك مهام مسندة الحين. شوف «كل الطلبات» واستلم طلب.':'ما فيه طلبات للحين.');
  }
}

function teamDyn(){
  const d=$('#dyn');if(!d)return;const own=role()==='owner';
  const all=Object.values(S.profiles),pend=all.filter(p=>p.status==='pending'),act=all.filter(p=>p.status!=='pending');
  const brOpts=sel=>S.branches.map(b=>`<option${b.name===sel?' selected':''}>${esc(b.name)}</option>`).join('');
  let h='';
  if(own)h+=`<section class="blk"><h3>حسابات بانتظار الموافقة (${pend.length})</h3>${pend.length?pend.map(p=>`<div class="mem" data-pid="${p.id}"><div><b>${esc(p.full_name)}</b> <span class="meta">${esc(p.phone||'')} · ${ago(p.created_at)}</span></div><div class="row"><select data-f="role" aria-label="الدور">${['employee','tech','supervisor'].map(k=>`<option value="${k}"${p.role===k?' selected':''}>${ROLE[k]}</option>`).join('')}</select><select data-f="branch" aria-label="الفرع"><option value="">بدون فرع</option>${brOpts(p.branch)}${p.branch&&!S.branches.some(b=>b.name===p.branch)?`<option selected>${esc(p.branch)}</option>`:''}</select></div><div class="row"><button class="btn red" data-act="ok">موافقة</button><button class="btn ghost" data-act="no">رفض</button></div></div>`).join(''):'<p class="empty">ما فيه حسابات جديدة. أرسل رابط التطبيق لفريقك من تحت.</p>'}</section>`;
  h+=`<section class="blk"><h3>الأعضاء (${act.length})</h3>${act.map(p=>`<div class="mem" data-pid="${p.id}"><div><b>${esc(p.full_name)}</b>${p.id===S.me.id?' (أنت)':''} <span class="meta">${esc(p.phone||'')} · ${esc(ROLE[p.role])}${p.branch?' · '+esc(p.branch):''}${p.status==='disabled'?' · <b style="color:var(--red)">موقوف</b>':''}</span></div>${own&&p.role!=='owner'?`<div class="row"><select data-f="role" data-save="1" aria-label="الدور">${['employee','tech','supervisor'].map(k=>`<option value="${k}"${p.role===k?' selected':''}>${ROLE[k]}</option>`).join('')}</select><select data-f="branch" data-save="1" aria-label="الفرع"><option value="">بدون فرع</option>${brOpts(p.branch)}</select></div><div class="row"><input data-f="pw" type="text" placeholder="كلمة مرور جديدة" autocomplete="off" style="flex:1 1 140px"><button class="btn ghost" data-act="pw">تغيير</button><button class="btn ghost" data-act="dis">${p.status==='disabled'?'تفعيل':S.arm==='dis'+p.id?'تأكيد الإيقاف':'إيقاف'}</button></div>`:''}</div>`).join('')}</section>`;
  if(!busyIn(d))d.innerHTML=h;
  const b=$('#brs');if(b)b.innerHTML=S.branches.length?S.branches.map(x=>`<span class="chip">${esc(x.name)}${boss()?`<button data-act="brx" data-id="${x.id}" aria-label="حذف ${esc(x.name)}">×</button>`:''}</span>`).join(''):'<p class="empty">أضف فروعك عشان تظهر للموظفين.</p>';
}
const busyIn=el=>{const a=document.activeElement;return !!(a&&el.contains(a)&&/^(INPUT|TEXTAREA)$/.test(a.tagName)&&a.value)};
function fillBranches(){$('#brl').innerHTML=S.branches.map(b=>`<option value="${esc(b.name)}">`).join('')}

/* ---------- ticket detail ---------- */
async function loadDetail(){
  const id=S.open;if(!id)return;
  const [e,f,c]=await Promise.all([
    S.sb.from('ticket_events').select('*').eq('ticket_id',id).order('at'),
    S.sb.from('files').select('*').eq('ticket_id',id).order('at'),
    S.sb.from('costs').select('*').eq('ticket_id',id).order('at')]);
  if(S.open!==id)return;
  const need=(f.data||[]).map(x=>x.path).filter(p=>!S.urls[p]);
  if(need.length){const {data}=await S.sb.storage.from('attachments').createSignedUrls(need,60*60*6);(data||[]).forEach(u=>{if(u.signedUrl)S.urls[u.path]=u.signedUrl})}
  S.detail={id,events:e.data||[],files:f.data||[],costs:c.data||[]};
  sheet();
}
function busySheet(){const a=document.activeElement;return S.busyUp||!!(a&&a.closest('#pane')&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&a.type!=='file')||!!$('#costF [name=item]')?.value||!!$('#costF [name=inv]')?.files?.length||!!$('#note')?.value}
function sheet(force){
  const t=S.tickets.find(x=>x.id===S.open),el=$('#sheet');
  if(!t){el.hidden=true;S.open=null;return}
  if(!force&&!el.hidden&&busySheet())return;
  const D=S.detail?.id===t.id?S.detail:{events:[],files:[],costs:[]};
  const r=role(),B=boss(),mineT=t.assignee===S.me.id,s=ST[t.status]||ST.new,work=B||(r==='tech'&&mineT);
  const tot=D.costs.reduce((a,c)=>a+(+c.amount||0),0);
  let acts='';
  if(B)acts+=`<h3>إسناد لفني</h3><div class="row"><select id="asg" style="flex:1" aria-label="الفني"><option value="">اختر فني</option>${techs().map(p=>`<option value="${p.id}"${t.assignee===p.id?' selected':''}>${esc(p.full_name)}</option>`).join('')}</select><button class="btn" data-act="asg">إسناد</button></div>`;
  if(r==='tech'&&!t.assignee&&t.status!=='done')acts+=`<button class="btn red" data-act="take">استلام المهمة</button>`;
  if(work&&t.status!=='done')acts+=`<h3>تحديث الحالة</h3><div class="row">${['progress','parts','done'].filter(k=>k!==t.status).map(k=>`<button class="btn${k==='done'?' red':' ghost'}" data-act="st" data-s="${k}">${ST[k][0]}</button>`).join('')}</div>`;
  acts+=`<h3>المرفقات</h3><label class="btn ghost" style="display:inline-flex;align-items:center;justify-content:center">📎 إرفاق صورة أو فاتورة PDF<input type="file" id="fUp" accept="image/*,application/pdf" hidden></label>`;
  if(work)acts+=`<h3>إضافة تكلفة</h3><form class="row" id="costF"><input name="item" required maxlength="60" placeholder="البند: قطعة غيار، أجرة…" style="flex:2 1 160px"><input name="amt" required type="number" min="0" step="0.01" inputmode="decimal" placeholder="المبلغ (ريال)" style="flex:1 1 110px"><label class="btn ghost" style="display:inline-flex;align-items:center;font-weight:500"><span>🧾 فاتورة</span><input type="file" name="inv" accept="image/*,application/pdf" hidden></label><button class="btn">إضافة</button></form>`;
  if(t.status==='done'&&(B||t.created_by===S.me.id))acts+=`<button class="btn ghost" data-act="reopen">إعادة فتح الطلب</button>`;
  acts+=`<label style="display:grid;gap:6px;font-weight:600;font-size:14px">ملاحظة<textarea id="note" maxlength="1000" placeholder="تُضاف مع أي تحديث، أو أرسلها وحدها"></textarea></label><button class="btn ghost" data-act="note">إضافة ملاحظة</button>`;
  if(r==='owner')acts+=`<button class="btn ghost" data-act="del" style="color:var(--red)">${S.arm==='del'+t.id?'اضغط مرة ثانية لحذف الطلب نهائياً':'حذف الطلب'}</button>`;
  const fl=D.files.map(x=>{const u=S.urls[x.path];if(!u)return '';return x.ct==='img'?`<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="${KIND[x.kind]||''}" loading="lazy"><span>${KIND[x.kind]||''}</span></a>`:`<a href="${esc(u)}" target="_blank" rel="noopener" class="pdf"><b>PDF</b><span>${esc(x.name||KIND[x.kind]||'ملف')}</span></a>`}).join('');
  $('#pane').innerHTML=`<div class="hd"><div><span class="top"><span class="pill" style="--c:${s[1]}">${s[0]}</span>${late(t)?'<span class="late">متأخر</span>':''}</span><h2>${esc(t.asset)}</h2><p class="sub">#${t.id} · ${fmt.format(ms(t.created_at))}</p></div><button class="x" data-act="close" aria-label="إغلاق">×</button></div>
   <div class="kv"><div><span>الفرع</span>${esc(t.branch||'—')}</div><div><span>النوع</span>${esc(t.cat)}</div><div><span>الأولوية</span>${(PR[t.pri]||PR.normal)[0]}</div><div><span>رفعه</span>${esc(nm(t.created_by))}</div><div><span>الفني</span>${t.assignee?esc(nm(t.assignee)):'لم يُسند'}</div><div><span>آخر تحديث</span>${ago(t.updated_at)}</div></div>
   <p class="desc">${esc(t.descr)}</p>
   ${fl?`<h3 style="font-size:16px">المرفقات</h3><div class="files">${fl}</div>`:''}
   ${D.costs.length?`<h3 style="font-size:16px;margin-top:12px">التكلفة</h3><div class="costs">${D.costs.map(c=>`<div><span>${esc(c.item)}${c.file_path?' 🧾':''}<small>${esc(nm(c.by_user))} · ${fmt.format(ms(c.at))}</small></span><b>${money(c.amount)}</b>${B?`<button data-act="cx" data-id="${c.id}" aria-label="حذف البند">${S.arm==='cx'+c.id?'تأكيد':'×'}</button>`:''}</div>`).join('')}<div class="tot"><span>الإجمالي</span><b>${money(tot)}</b></div></div>`:''}
   <div class="acts">${acts}</div>
   <h3 style="font-size:16px">سجل الطلب</h3>
   <ul class="log">${D.events.slice().reverse().map(e=>`<li><small>${fmt.format(ms(e.at))}</small>${esc(nm(e.by_user))} ${esc(e.text)}${e.target?' ← '+esc(nm(e.target)):''}${e.note?`<q>${esc(e.note)}</q>`:''}</li>`).join('')||'<li>…</li>'}</ul>`;
  el.hidden=false;
}

async function logEv(id,text,extra={}){const n=$('#note'),note=extra.skipNote?'':(n?.value.trim()||'');delete extra.skipNote;const {error}=await S.sb.from('ticket_events').insert({ticket_id:id,by_user:S.me.id,text,note:note||null,...extra});if(!error&&note&&n)n.value='';return error}
async function upd(t,f,text,extra={}){
  const {data,error}=await S.sb.from('tickets').update(f).eq('id',t.id).select();
  if(error||!data?.length){toast(error?errMsg(error):'ما عندك صلاحية لهذا التعديل');return}
  const i=S.tickets.findIndex(x=>x.id===t.id);if(i>=0)S.tickets[i]=data[0];
  await logEv(t.id,text,extra);toast('تم الحفظ');sheet(true);loadDetail();refresh();
}
async function shrink(f){try{const b=await createImageBitmap(f),k=Math.min(1,1600/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.round(b.width*k);c.height=Math.round(b.height*k);c.getContext('2d').drawImage(b,0,0,c.width,c.height);return await new Promise(r=>c.toBlob(x=>r(x||f),'image/jpeg',.82))}catch(e){return f}}
async function upload(tid,file,kind){
  const img=file.type.startsWith('image/');if(!img&&file.type!=='application/pdf')throw new Error('الملف لازم يكون صورة أو PDF');
  const blob=img?await shrink(file):file,ext=img?(blob.type==='image/jpeg'?'jpg':(file.name.split('.').pop()||'jpg')):'pdf';
  const path=`t${tid}/${Date.now()}-${Math.random().toString(36).slice(2,8)}.${ext}`;
  const {error}=await S.sb.storage.from('attachments').upload(path,blob,{contentType:img?(blob.type||file.type):'application/pdf'});
  if(error)throw error;
  const {error:e2}=await S.sb.from('files').insert({ticket_id:tid,path,kind,ct:img?'img':'pdf',name:(file.name||'').slice(0,60),by_user:S.me.id});
  if(e2)throw e2;return path;
}

/* ---------- events ---------- */
document.addEventListener('click',async ev=>{
  const nb=ev.target.closest('[data-nav]');if(nb){S.view=nb.dataset.nav;buildView();scrollTo(0,0);return}
  const ob=ev.target.closest('[data-open]');if(ob){S.open=+ob.dataset.open;S.arm=null;S.detail=null;sheet(true);loadDetail();return}
  if(ev.target.id==='sheet'){S.open=null;$('#sheet').hidden=true;return}
  if(ev.target.id==='out'){await S.sb.auth.signOut();return}
  if(ev.target.id==='inst'&&deferred){deferred.prompt();deferred=null;$('#inst').hidden=true;return}
  const b=ev.target.closest('[data-act]');if(!b)return;
  const a=b.dataset.act,t=S.tickets.find(x=>x.id===S.open),me=S.me?.id;
  const mem=b.closest('[data-pid]'),pid=mem?.dataset.pid;
  if(a==='close'){S.open=null;$('#sheet').hidden=true}
  else if(a==='retry'){start()}
  else if(a==='atab'){S.authTab=b.dataset.t;authScreen()}
  else if(a==='tipx'){try{localStorage.setItem('mt-tip','1')}catch(e){}$('#tip')?.remove()}
  else if(a==='copy'){try{await navigator.clipboard.writeText($('#lnk').value);toast('تم نسخ الرابط')}catch(e){$('#lnk').select()}}
  else if(a==='take'&&t)upd(t,{assignee:me,status:'assigned'},'استلم المهمة');
  else if(a==='asg'&&t){const v=$('#asg').value;if(!v){toast('اختر فني');return}upd(t,{assignee:v,status:t.status==='new'?'assigned':t.status},'أسند الطلب',{target:v})}
  else if(a==='st'&&t)upd(t,{status:b.dataset.s},'غيّر الحالة إلى «'+ST[b.dataset.s][0]+'»');
  else if(a==='reopen'&&t)upd(t,{status:t.assignee?'assigned':'new'},'أعاد فتح الطلب');
  else if(a==='note'&&t){const n=$('#note');if(!n.value.trim()){toast('اكتب الملاحظة أولاً');n.focus();return}b.disabled=true;const e=await logEv(t.id,'أضاف ملاحظة');b.disabled=false;if(e)toast(errMsg(e));else{toast('تمت الإضافة');sheet(true);loadDetail()}}
  else if(a==='cx'&&t){const id=+b.dataset.id,c=S.detail?.costs.find(x=>x.id===id);if(!c)return;if(S.arm!=='cx'+id){S.arm='cx'+id;sheet(true);return}S.arm=null;const {error}=await S.sb.from('costs').delete().eq('id',id);if(error){toast(errMsg(error));return}await logEv(t.id,'حذف بند تكلفة: '+c.item+' — '+money(c.amount),{skipNote:true});S.costs=S.costs.filter(x=>!(x.ticket_id===t.id&&+x.amount===+c.amount&&x.at===c.at));loadDetail();refresh()}
  else if(a==='del'&&t){if(S.arm!=='del'+t.id){S.arm='del'+t.id;sheet(true);return}const paths=(S.detail?.files||[]).map(f=>f.path);if(paths.length)await S.sb.storage.from('attachments').remove(paths);const {error}=await S.sb.from('tickets').delete().eq('id',t.id);if(error){toast(errMsg(error));return}S.tickets=S.tickets.filter(x=>x.id!==t.id);S.open=null;$('#sheet').hidden=true;toast('تم حذف الطلب');refresh()}
  else if((a==='ok'||a==='no')&&pid){b.disabled=true;const f=a==='ok'?{status:'active',role:mem.querySelector('[data-f=role]').value,branch:mem.querySelector('[data-f=branch]').value||null}:{status:'disabled'};const {error}=await S.sb.from('profiles').update(f).eq('id',pid);if(error){b.disabled=false;toast(errMsg(error))}else{toast(a==='ok'?'تم تفعيل الحساب':'تم الرفض');load()}}
  else if(a==='dis'&&pid){const p=S.profiles[pid];if(p.status!=='disabled'&&S.arm!=='dis'+pid){S.arm='dis'+pid;teamDyn();return}S.arm=null;const {error}=await S.sb.from('profiles').update({status:p.status==='disabled'?'active':'disabled'}).eq('id',pid);if(error)toast(errMsg(error));else load()}
  else if(a==='pw'&&pid){const i=mem.querySelector('[data-f=pw]'),pw=i.value.trim();if(pw.length<6){toast('كلمة المرور لازم 6 أحرف على الأقل');return}b.disabled=true;const {error}=await S.sb.rpc('admin_set_password',{uid:pid,pw});b.disabled=false;if(error)toast(errMsg(error));else{i.value='';toast('تم تغيير كلمة المرور، أعطها للموظف')}}
  else if(a==='brx'){const {error}=await S.sb.from('branches').delete().eq('id',+b.dataset.id);if(error)toast(errMsg(error));else load()}
});
document.addEventListener('change',async ev=>{
  const el=ev.target;
  if(el.id==='fSt'||el.id==='fBr')refresh();
  else if(el.dataset.save){const pid=el.closest('[data-pid]').dataset.pid;const {error}=await S.sb.from('profiles').update({[el.dataset.f]:el.value||null}).eq('id',pid);if(error)toast(errMsg(error));else{toast('تم الحفظ');load()}}
  else if(el.id==='ph'&&el.files[0]){S.photo=el.files[0];const img=$('#phv');img.src=URL.createObjectURL(S.photo);img.hidden=false}
  else if(el.name==='inv'&&el.files[0]){el.previousElementSibling.textContent='🧾 ✓'}
  else if(el.id==='fUp'&&el.files[0]){const t=S.tickets.find(x=>x.id===S.open);if(!t)return;S.busyUp=true;toast('جارٍ رفع الملف…');try{const isPdf=el.files[0].type==='application/pdf';await upload(t.id,el.files[0],isPdf?'inv':'work');S.busyUp=false;await logEv(t.id,isPdf?'أرفق فاتورة':'أرفق صورة',{skipNote:true});toast('تم رفع الملف');loadDetail()}catch(e){S.busyUp=false;toast(errMsg(e))}}
});
document.addEventListener('input',ev=>{if(ev.target.id==='fQ')refresh()});
document.addEventListener('submit',async ev=>{
  ev.preventDefault();const f=ev.target,fd=new FormData(f),btn=f.querySelector('button:not([type=button])'),err=f.querySelector('#aerr');
  const fail=m=>{btn.disabled=false;if(err)err.textContent=m;else toast(m)};
  if(f.id==='inF'){btn.disabled=true;if(err)err.textContent='';const {error}=await S.sb.auth.signInWithPassword({email:emailOf(fd.get('phone')),password:fd.get('pw')});if(error)fail(errMsg(error))}
  else if(f.id==='upF'){const ph=phoneId(fd.get('phone'));if(ph.length<9){fail('اكتب رقم جوال صحيح');return}btn.disabled=true;if(err)err.textContent='';
    const {data,error}=await S.sb.auth.signUp({email:emailOf(ph),password:fd.get('pw'),options:{data:{full_name:fd.get('name').trim(),phone:ph,role:fd.get('role'),branch:(fd.get('branch')||'').trim()}}});
    if(error)fail(errMsg(error));else if(!data.session)fail('تم إنشاء الحساب، لكن تأكيد الإيميل مفعّل في Supabase. اطلب من المدير يطفيه ثم سجّل دخول.')}
  else if(f.id==='newF'){btn.disabled=true;btn.textContent='جارٍ الإرسال…';
    const {data,error}=await S.sb.from('tickets').insert({branch:fd.get('branch').trim(),cat:fd.get('cat'),asset:fd.get('asset').trim(),descr:fd.get('desc').trim(),pri:fd.get('pri'),created_by:S.me.id}).select().single();
    if(error){btn.disabled=false;btn.textContent='إرسال الطلب';toast(errMsg(error));return}
    await logEv(data.id,'رفع الطلب',{skipNote:true});
    if(S.photo){try{await upload(data.id,S.photo,'report')}catch(e){toast('انرفع الطلب، لكن الصورة ما انرفعت: '+errMsg(e))}}
    S.tickets.unshift(data);toast('تم إرسال الطلب #'+data.id);S.view=NAV[role()][0][0];buildView()}
  else if(f.id==='costF'){const t=S.tickets.find(x=>x.id===S.open);if(!t)return;const item=fd.get('item').trim(),amt=Math.round(parseFloat(fd.get('amt'))*100)/100,file=f.querySelector('[name=inv]').files[0];if(!item||!(amt>=0))return;btn.disabled=true;S.busyUp=true;
    try{let path=null;if(file){toast('جارٍ رفع الفاتورة…');path=await upload(t.id,file,'inv')}
      const {data:cd,error}=await S.sb.from('costs').insert({ticket_id:t.id,item,amount:amt,file_path:path,by_user:S.me.id}).select().single();if(error)throw error;
      S.costs.push({ticket_id:cd.ticket_id,amount:cd.amount,at:cd.at});S.busyUp=false;f.reset();
      await logEv(t.id,'أضاف تكلفة: '+item+' — '+money(amt),{skipNote:true});toast('تمت إضافة التكلفة');loadDetail();refresh()}catch(e){S.busyUp=false;btn.disabled=false;toast(errMsg(e))}}
  else if(f.id==='brF'){const v=(fd.get('b')||'').trim();if(!v)return;const {error}=await S.sb.from('branches').insert({name:v});if(error)toast(/duplicate/i.test(error.message)?'الفرع موجود':errMsg(error));else{f.reset();load()}}
});

/* ---------- install ---------- */
let deferred=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e;$('#inst').hidden=false});
if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));

boot();
}
