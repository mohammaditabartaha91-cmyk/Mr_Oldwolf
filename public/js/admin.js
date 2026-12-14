const $=id=>document.getElementById(id);
let editingId=null;

async function api(url,options={}){
  try{
    const r=await fetch(url,options);
    let data={}; try{data=await r.json()}catch{}
    if(r.status===401){location.href="/login.html";return null;}
    return {ok:r.ok,status:r.status,data};
  }catch(e){return {ok:false,status:0,data:{error:"ارتباط با سرور برقرار نشد."}};}
}
function esc(s){return String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]));}
function msg(t,ok=true){$("productMsg").textContent=t;$("productMsg").style.color=ok?"#4ade80":"#f87171";}

function resetProductForm(){
  editingId=null;
  ["name","price","stock","discount","image","images","desc"].forEach(id=>$(id).value="");
  $("category").value="سایر";
  $("productSubmit").textContent="افزودن محصول";
  $("cancelEdit").style.display="none";
}

async function editProduct(id){
  const r=await api("/api/admin/products"); if(!r)return;
  const p=r.data.find(x=>Number(x.id)===Number(id)); if(!p)return msg("محصول پیدا نشد.",false);
  editingId=p.id;
  $("name").value=p.name||"";
  $("price").value=p.price??"";
  $("stock").value=p.stock??"";
  $("discount").value=p.discount??0;
  $("category").value=p.category||"سایر";
  $("image").value=p.image||"";
  let imgs=Array.isArray(p.images)?p.images:[];
  if(!imgs.length&&p.image)imgs=[p.image];
  $("images").value=imgs.join("\n");
  $("desc").value=p.description||"";
  $("productSubmit").textContent="ذخیره تغییرات";
  $("cancelEdit").style.display="block";
  scrollTo({top:0,behavior:"smooth"});
}

async function saveProduct(){
  const name=$("name").value.trim();
  const price=Number($("price").value);
  const stock=Number($("stock").value);
  const discount=Math.min(100,Math.max(0,Number($("discount").value)||0));
  const category=$("category").value;
  const image=$("image").value.trim();
  const images=$("images").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  const description=$("desc").value.trim();

  if(!name)return msg("نام محصول را وارد کنید.",false);
  if(!Number.isFinite(price)||price<0)return msg("قیمت را وارد کنید.",false);
  if(!Number.isFinite(stock)||stock<0)return msg("موجودی را وارد کنید.",false);

  const body={name,price,stock,discount,category,image,images,description};
  const r=await api(editingId!==null?"/api/admin/products/"+editingId:"/api/admin/products",{
    method:editingId!==null?"PUT":"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify(body)
  });
  if(!r)return;
  if(!r.ok)return msg(r.data.error||"ذخیره انجام نشد.",false);
  const wasEditing=editingId!==null;
  resetProductForm();
  msg(wasEditing?"محصول ویرایش شد.":"محصول اضافه شد.");
  await load();
}

async function del(id){
  if(!confirm("حذف شود؟"))return;
  const r=await api("/api/admin/products/"+id,{method:"DELETE"});
  if(r&&r.ok)load();
}
async function delOrder(id){
  if(!confirm("سفارش حذف شود؟"))return;
  const r=await api("/api/admin/orders/"+encodeURIComponent(id),{method:"DELETE"});
  if(r&&r.ok)load();
}
async function status(id,value){
  await api("/api/admin/orders/"+encodeURIComponent(id),{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:value})});
}
async function changePass(){
  const r=await api("/api/admin/password",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({currentPassword:$("old").value,newPassword:$("newp").value})});
  $("passmsg").textContent=r?.ok?"رمز تغییر کرد.":(r?.data?.error||"خطا");
}
async function logout(){await fetch("/api/logout",{method:"POST"});location.href="/login.html";}

async function load(){
  const p=await api("/api/admin/products"),o=await api("/api/admin/orders"); if(!p||!o)return;
  const ps=Array.isArray(p.data)?p.data:[],os=Array.isArray(o.data)?o.data:[];
  $("statProducts").textContent=ps.length;$("statOrders").textContent=os.length;
  $("products").innerHTML=ps.map(x=>`<div class="adminRow"><div><b>${esc(x.name)}</b><small>${Number(x.price||0).toLocaleString("fa-IR")} تومان${Number(x.discount)>0?` | تخفیف: ${x.discount}%`:""}<br>دسته: ${esc(x.category||"سایر")} | موجودی: ${x.stock} | عکس: ${(Array.isArray(x.images)?x.images.length:(x.image?1:0))}</small></div><div><button class="submit" onclick="editProduct(${x.id})">ویرایش</button><button class="danger" onclick="del(${x.id})">حذف</button></div></div>`).join("")||"<p class='muted'>محصولی نیست.</p>";
  $("orders").innerHTML=os.map(x=>`<div class="orderRow"><div><b>${esc(x.id)}</b><small>${esc(x.phone)}<br>${Number(x.total||0).toLocaleString("fa-IR")} تومان</small></div><select onchange="status('${esc(x.id)}',this.value)"><option ${x.status==="جدید"?"selected":""}>جدید</option><option ${x.status==="در حال بررسی"?"selected":""}>در حال بررسی</option><option ${x.status==="تکمیل شد"?"selected":""}>تکمیل شد</option><option ${x.status==="لغو شد"?"selected":""}>لغو شد</option></select><button class="danger" onclick="delOrder('${esc(x.id)}')">حذف</button></div>`).join("")||"<p class='muted'>سفارشی نیست.</p>";
}
load();
