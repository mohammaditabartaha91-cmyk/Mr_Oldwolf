let products=[];
let cart=JSON.parse(localStorage.getItem("gs_cart")||"[]");
let currentProduct=null;
let currentRating=0;

const money=n=>Number(n||0).toLocaleString("fa-IR");
const esc=s=>String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[m]));

function productImages(p){
  let list=[];
  if(Array.isArray(p.images)) list=p.images;
  else if(typeof p.images==="string"){
    try{
      const parsed=JSON.parse(p.images);
      if(Array.isArray(parsed)) list=parsed;
    }catch{
      list=p.images.split(/\r?\n|,/);
    }
  }
  list=list.map(x=>String(x||"").trim()).filter(Boolean);
  if(p.image && !list.includes(p.image)) list.unshift(p.image);
  return [...new Set(list)];
}

function stars(n){
  n=Math.max(0,Math.min(5,Math.round(Number(n)||0)));
  return "★".repeat(n)+"☆".repeat(5-n);
}

async function load(){
  const r=await fetch("/api/products",{cache:"no-store"});
  products=await r.json();

  // Keep only cart items that still exist in the server product list.
  cart=cart
    .filter(x=>products.some(p=>String(p.id)===String(x.id)))
    .map(x=>({id:Number(x.id),qty:Math.max(1,Number(x.qty)||1)}));

  save();
  draw();
  if(document.getElementById("items")) cartDraw();
}

function draw(){
  document.getElementById("pc").textContent=products.length+" محصول";
  document.getElementById("count").textContent=cart.reduce((a,x)=>a+x.qty,0);
  document.getElementById("grid").innerHTML=products.map(p=>{
    const imgs=productImages(p);
    const image=imgs[0]||"";
    return `<article class="product" onclick="openProduct(${Number(p.id)})">
      <div class="pic">${image?`<img src="${esc(image)}" alt="${esc(p.name)}">`:`<span>GAME<br>SHOP</span>`}</div>
      <div class="pbody">
        <h3>${esc(p.name)}</h3>
        <p>${esc(p.description||"")}</p>
        <div class="price">${money(p.price)} <small>تومان</small></div>
        <div class="stock">${Number(p.stock)>0?"● موجود":"● ناموجود"}</div>
        <button class="add" ${Number(p.stock)<1?"disabled":""} onclick="event.stopPropagation();add(${Number(p.id)})">افزودن به سبد خرید</button>
      </div>
    </article>`;
  }).join("")||"<p class='muted'>محصولی ثبت نشده.</p>";
}

function add(id){
  const p=products.find(x=>Number(x.id)===Number(id));
  if(!p||Number(p.stock)<1)return;
  const item=cart.find(x=>Number(x.id)===Number(id));
  if(item){
    if(item.qty>=Number(p.stock))return;
    item.qty++;
  }else cart.push({id:Number(id),qty:1});
  save();draw();
}

function save(){localStorage.setItem("gs_cart",JSON.stringify(cart));}
function openCart(){document.getElementById("modal").classList.remove("hidden");cartDraw();}
function closeCart(){document.getElementById("modal").classList.add("hidden");}

function cartDraw(){
  let total=0;
  document.getElementById("items").innerHTML=cart.map(x=>{
    const p=products.find(a=>Number(a.id)===Number(x.id));
    if(!p)return"";
    total+=Number(p.price)*Number(x.qty);
    return `<div class="cartRow"><div><b>${esc(p.name)}</b><small> × ${x.qty}</small></div><strong>${money(p.price*x.qty)}</strong><button onclick="removeItem(${p.id})">حذف</button></div>`;
  }).join("")||"<p class='muted'>سبد خرید خالی است.</p>";
  document.getElementById("total").textContent=money(total);
}

function removeItem(id){
  cart=cart.filter(x=>Number(x.id)!==Number(id));
  save();draw();cartDraw();
}

async function checkout(){
  const phone=document.getElementById("phone").value.trim();
  const rubika=document.getElementById("rubika").value.trim();
  const telegram=document.getElementById("telegram").value.trim();
  const msg=document.getElementById("msg");

  if(!cart.length)return msg.textContent="سبد خرید خالی است.";
  if(!phone||(!rubika&&!telegram))
    return msg.textContent="شماره تلفن و حداقل یکی از آیدی‌ها را وارد کنید.";

  // Rebuild the payload from the current server products.
  const validItems=cart
    .map(x=>{
      const p=products.find(a=>String(a.id)===String(x.id));
      return p ? {id:p.id,qty:Math.max(1,Number(x.qty)||1)} : null;
    })
    .filter(Boolean);

  if(validItems.length!==cart.length){
    cart=validItems;
    save();
    draw();
    cartDraw();
    return msg.textContent="یک محصول از سبد خرید دیگر در فروشگاه وجود ندارد؛ سبد خرید به‌روز شد.";
  }

  try{
    const r=await fetch("/api/orders",{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({
        items:validItems,
        phone,
        rubika,
        telegram
      })
    });

    const raw=await r.text();
    let d={};
    try{d=JSON.parse(raw)}catch{}

    if(!r.ok){
      return msg.textContent="❌ "+(d.error||("خطای سرور: "+r.status));
    }

    msg.textContent="✅ سفارش ثبت شد؛ کد سفارش: "+d.orderId;
    cart=[];
    save();
    await load();
    cartDraw();
  }catch(e){
    msg.textContent="❌ خطا در ارتباط با سرور.";
  }
}

async function openProduct(id){
  const p=products.find(x=>Number(x.id)===Number(id));
  if(!p)return;
  currentProduct=p;
  currentRating=0;
  document.getElementById("productModal").classList.remove("hidden");
  document.body.style.overflow="hidden";
  document.getElementById("productDetails").innerHTML="<div class='muted'>در حال بارگذاری محصول...</div>";
  await refreshProduct();
}

async function refreshProduct(){
  if(!currentProduct)return;
  const p=currentProduct;
  let data={reviews:[],count:0,average:0};
  try{
    const r=await fetch("/api/products/"+encodeURIComponent(p.id)+"/reviews",{cache:"no-store"});
    if(r.ok)data=await r.json();
  }catch(e){}
  renderProductDetails(p,data);
}

function closeProduct(){
  document.getElementById("productModal").classList.add("hidden");
  document.body.style.overflow="";
  currentProduct=null;
}

function renderProductDetails(p,data){
  const images=productImages(p);
  const main=images[0]||"";
  const reviews=Array.isArray(data.reviews)?data.reviews:[];
  const avg=Number(data.average||0);
  const count=Number(data.count||reviews.length||0);

  document.getElementById("productDetails").innerHTML=`
    <div class="detailTop">
      <div class="gallery">
        <div class="mainImage">${main?`<img id="mainProductImage" src="${esc(main)}" alt="${esc(p.name)}">`:`<div class="noImage">GAME<br>SHOP</div>`}</div>
        <div class="thumbs">
          ${images.length?images.map((img,i)=>`<button class="thumb ${i===0?"active":""}" onclick="changeProductImage(this.dataset.src,this)" data-src="${esc(img)}"><img src="${esc(img)}" alt=""></button>`).join(""):"<span class='muted'>تصویر بیشتری ثبت نشده است.</span>"}
        </div>
      </div>
      <div class="detailInfo">
        <div class="detailBadge">GAME SHOP</div>
        <h1>${esc(p.name)}</h1>
        <div class="ratingSummary"><span class="stars">${stars(avg)}</span><b>${avg?avg.toFixed(1):"بدون امتیاز"}</b><span>(${count} نظر)</span></div>
        <div class="detailPrice">${money(p.price)} <small>تومان</small></div>
        <div class="detailStock ${Number(p.stock)>0?"ok":"out"}">${Number(p.stock)>0?`● موجود — ${p.stock} عدد`:"● ناموجود"}</div>
        <button class="detailAdd" ${Number(p.stock)<1?"disabled":""} onclick="add(${Number(p.id)});cartDraw()">🛒 افزودن به سبد خرید</button>
      </div>
    </div>
    <section class="detailDescription"><h2>توضیحات محصول</h2><p>${esc(p.description||"توضیحی ثبت نشده است.").replace(/\n/g,"<br>")}</p></section>
    <section class="reviews">
      <div class="reviewHead"><div><h2>نظرات کاربران</h2><p>نظر و امتیازت را ثبت کن.</p></div><div class="reviewScore"><b>${avg?avg.toFixed(1):"—"}</b><span class="stars">${stars(avg)}</span><small>${count} نظر</small></div></div>
      <div class="reviewForm">
        <h3>ثبت نظر</h3>
        <input id="reviewName" maxlength="40" placeholder="نام شما">
        <div class="ratingInput" id="ratingInput">${[1,2,3,4,5].map(n=>`<button type="button" data-rating="${n}" onclick="setRating(${n})">★</button>`).join("")}</div>
        <textarea id="reviewText" maxlength="1000" placeholder="نظر شما درباره این محصول..."></textarea>
        <button class="submit" onclick="submitReview()">ثبت نظر</button>
        <div id="reviewMsg"></div>
      </div>
      <div class="reviewList">${reviews.length?reviews.map(r=>`<article class="review"><div class="reviewAvatar">${esc(String(r.name||"?").slice(0,1))}</div><div class="reviewBody"><div class="reviewMeta"><b>${esc(r.name)}</b><span class="stars">${stars(r.rating)}</span></div><p>${esc(r.text).replace(/\n/g,"<br>")}</p><small>${formatDate(r.createdAt)}</small></div></article>`).join(""):"<div class='emptyReviews'>هنوز نظری برای این محصول ثبت نشده است.</div>"}</div>
    </section>`;
  currentRating=0;
}

function changeProductImage(src,btn){
  const img=document.getElementById("mainProductImage");
  if(img)img.src=src;
  document.querySelectorAll(".thumb").forEach(x=>x.classList.remove("active"));
  btn.classList.add("active");
}

function setRating(n){
  currentRating=n;
  document.querySelectorAll("#ratingInput button").forEach(b=>b.classList.toggle("selected",Number(b.dataset.rating)<=n));
}

function formatDate(v){
  try{return new Date(v).toLocaleDateString("fa-IR",{year:"numeric",month:"long",day:"numeric"});}
  catch{return "";}
}

async function submitReview(){
  if(!currentProduct)return;
  const msg=document.getElementById("reviewMsg");
  const name=document.getElementById("reviewName").value.trim();
  const text=document.getElementById("reviewText").value.trim();
  if(!name)return msg.textContent="نام خود را وارد کنید.";
  if(!currentRating)return msg.textContent="اول امتیاز ستاره‌ای را انتخاب کنید.";
  if(!text)return msg.textContent="متن نظر را وارد کنید.";

  msg.textContent="در حال ثبت نظر...";
  try{
    const r=await fetch("/api/products/"+encodeURIComponent(currentProduct.id)+"/reviews",{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({name,text,rating:Number(currentRating)})
    });
    const raw=await r.text();
    let d={};
    try{d=JSON.parse(raw)}catch{}
    if(!r.ok){
      msg.textContent="❌ "+(d.error||("خطای سرور: "+r.status));
      return;
    }
    msg.textContent="✅ نظر با موفقیت ثبت شد.";
    await refreshProduct();
  }catch(e){
    msg.textContent="❌ اتصال به سرور برقرار نشد.";
  }
}

window.addEventListener("keydown",e=>{
  if(e.key==="Escape" && currentProduct)closeProduct();
});
load();
