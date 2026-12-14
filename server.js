const express = require("express");
const session = require("express-session");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = 3000;
const HOST = "0.0.0.0";

const DATA = path.join(__dirname, "data");

const pf = path.join(DATA, "products.json");
const of = path.join(DATA, "orders.json");
const sf = path.join(DATA, "settings.json");
const rf = path.join(DATA, "reviews.json");

fs.mkdirSync(DATA, { recursive: true });

for (const [f, v] of [
    [pf, []],
    [of, []],
    [rf, []]
]) {
    if (!fs.existsSync(f)) {
        fs.writeFileSync(f, JSON.stringify(v, null, 2));
    }
}

const read = (f) => {
    try {
        return JSON.parse(fs.readFileSync(f, "utf8"));
    } catch {
        return [];
    }
};

const write = (f, v) => {
    fs.writeFileSync(f, JSON.stringify(v, null, 2), "utf8");
};

const clean = (v, n = 5000) =>
    String(v ?? "").trim().slice(0, n);

function imgs(body, old = []) {
    let a = Array.isArray(body.images)
        ? body.images.map(x => clean(x, 1500)).filter(Boolean)
        : old.slice();

    let main = clean(body.image, 1500);

    if (main && !a.includes(main)) {
        a.unshift(main);
    }

    return {
        image: main || a[0] || "",
        images: [...new Set(a)]
    };
}


/* =========================
   MIDDLEWARE
========================= */

app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true }));

app.use(
    session({
        secret: process.env.SESSION_SECRET || "game-shop-session",
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,
            sameSite: "lax",
            maxAge: 86400000
        }
    })
);

app.use(express.static(path.join(__dirname, "public")));


/* =========================
   ADMIN AUTH
========================= */

const admin = (q, s, n) =>
    q.session.admin
        ? n()
        : s.status(401).json({
              error: "UNAUTHORIZED"
          });


/* =========================
   LOGIN
========================= */

app.post("/api/login", (q, s) => {
    let x = read(sf);

    if (
        q.body.username === (x.adminUser || "admin") &&
        q.body.password === (x.adminPass || "GameShop@123")
    ) {
        q.session.admin = true;
        return s.json({ ok: true });
    }

    s.status(401).json({
        error: "نام کاربری یا رمز عبور اشتباه است."
    });
});

app.post("/api/logout", (q, s) =>
    q.session.destroy(() =>
        s.json({ ok: true })
    )
);

app.get("/api/session", (q, s) =>
    s.json({
        admin: !!q.session.admin
    })
);


/* =========================
   PRODUCTS
========================= */

app.get("/api/products", (q, s) => {
    const a = read(pf).map(p => ({
        ...p,
        discountPercent: Math.min(
            100,
            Math.max(0, Number(p.discountPercent) || 0)
        )
    }));
    s.json(a);
});


/* =========================
   REVIEWS
   مسیر اصلی
========================= */

app.get("/api/products/:id/reviews", (q, s) => {
    const id = Number(q.params.id);
    const p = read(pf);

    if (!p.some(x => Number(x.id) === id)) {
        return s.status(404).json({
            error: "محصول پیدا نشد."
        });
    }

    const r = read(rf).filter(
        x => Number(x.productId) === id
    );

    const avg = r.length
        ? Math.round(
              r.reduce(
                  (a, x) => a + Number(x.rating),
                  0
              ) / r.length * 10
          ) / 10
        : 0;

    s.json({
        reviews: r,
        count: r.length,
        average: avg
    });
});


app.post("/api/products/:id/reviews", (q, s) => {
    const id = Number(q.params.id);
    const p = read(pf);

    if (!p.some(x => Number(x.id) === id)) {
        return s.status(404).json({
            error: "محصول پیدا نشد."
        });
    }

    const name = clean(q.body.name, 40);
    const text = clean(q.body.text, 1000);
    const rating = Number(q.body.rating);

    if (!name) {
        return s.status(400).json({
            error: "نام خود را وارد کنید."
        });
    }

    if (!text) {
        return s.status(400).json({
            error: "متن نظر را وارد کنید."
        });
    }

    if (
        !Number.isInteger(rating) ||
        rating < 1 ||
        rating > 5
    ) {
        return s.status(400).json({
            error: "امتیاز باید ۱ تا ۵ باشد."
        });
    }

    const r = read(rf);

    const review = {
        id: "RV-" + Date.now(),
        productId: id,
        name,
        text,
        rating,
        createdAt: new Date().toISOString()
    };

    r.unshift(review);

    write(rf, r);

    s.json({
        ok: true,
        review
    });
});


/* =========================
   REVIEW COMPATIBILITY
   برای نسخه‌های قدیمی فرانت
========================= */

app.get("/api/products/:id/review", (q, s) => {
    const id = Number(q.params.id);
    const p = read(pf);

    if (!p.some(x => Number(x.id) === id)) {
        return s.status(404).json({
            error: "محصول پیدا نشد."
        });
    }

    const r = read(rf).filter(
        x => Number(x.productId) === id
    );

    const avg = r.length
        ? Math.round(
              r.reduce(
                  (a, x) => a + Number(x.rating),
                  0
              ) / r.length * 10
          ) / 10
        : 0;

    s.json({
        reviews: r,
        count: r.length,
        average: avg
    });
});


app.post("/api/products/:id/review", (q, s) => {
    const id = Number(q.params.id);
    const p = read(pf);

    if (!p.some(x => Number(x.id) === id)) {
        return s.status(404).json({
            error: "محصول پیدا نشد."
        });
    }

    const name = clean(q.body.name, 40);
    const text = clean(q.body.text, 1000);
    const rating = Number(q.body.rating);

    if (!name) {
        return s.status(400).json({
            error: "نام خود را وارد کنید."
        });
    }

    if (!text) {
        return s.status(400).json({
            error: "متن نظر را وارد کنید."
        });
    }

    if (
        !Number.isInteger(rating) ||
        rating < 1 ||
        rating > 5
    ) {
        return s.status(400).json({
            error: "امتیاز باید ۱ تا ۵ باشد."
        });
    }

    const r = read(rf);

    const review = {
        id: "RV-" + Date.now(),
        productId: id,
        name,
        text,
        rating,
        createdAt: new Date().toISOString()
    };

    r.unshift(review);

    write(rf, r);

    s.json({
        ok: true,
        review
    });
});


/* =========================
   EXTRA REVIEW COMPATIBILITY
========================= */

app.get("/api/reviews/:id", (q, s) => {
    const id = Number(q.params.id);

    const r = read(rf).filter(
        x => Number(x.productId) === id
    );

    const avg = r.length
        ? Math.round(
              r.reduce(
                  (a, x) => a + Number(x.rating),
                  0
              ) / r.length * 10
          ) / 10
        : 0;

    s.json({
        reviews: r,
        count: r.length,
        average: avg
    });
});


app.post("/api/reviews/:id", (q, s) => {
    const id = Number(q.params.id);
    const p = read(pf);

    if (!p.some(x => Number(x.id) === id)) {
        return s.status(404).json({
            error: "محصول پیدا نشد."
        });
    }

    const name = clean(q.body.name, 40);
    const text = clean(q.body.text, 1000);
    const rating = Number(q.body.rating);

    if (!name) {
        return s.status(400).json({
            error: "نام خود را وارد کنید."
        });
    }

    if (!text) {
        return s.status(400).json({
            error: "متن نظر را وارد کنید."
        });
    }

    if (
        !Number.isInteger(rating) ||
        rating < 1 ||
        rating > 5
    ) {
        return s.status(400).json({
            error: "امتیاز باید ۱ تا ۵ باشد."
        });
    }

    const r = read(rf);

    const review = {
        id: "RV-" + Date.now(),
        productId: id,
        name,
        text,
        rating,
        createdAt: new Date().toISOString()
    };

    r.unshift(review);

    write(rf, r);

    s.json({
        ok: true,
        review
    });
});


/* =========================
   ADMIN PRODUCTS
========================= */

app.get(
    "/api/admin/products",
    (q, s) =>
        admin(q, s, () =>
            s.json(read(pf))
        )
);


app.post(
    "/api/admin/products",
    (q, s) =>
        admin(q, s, () => {

            const name = clean(q.body.name, 150);
            const price = Number(q.body.price);
            const stock = Number(q.body.stock);

            if (!name) {
                return s.status(400).json({
                    error: "نام محصول الزامی است."
                });
            }

            if (!Number.isFinite(price) || price < 0) {
                return s.status(400).json({
                    error: "قیمت نامعتبر است."
                });
            }

            if (!Number.isFinite(stock) || stock < 0) {
                return s.status(400).json({
                    error: "موجودی نامعتبر است."
                });
            }

            const a = read(pf);

            const im = imgs(q.body);

            const p = {
                id: Date.now(),
                name,
                price,
                stock,
                image: im.image,
                images: im.images,
                description: clean(q.body.description),
                discountPercent: Math.min(
                    100,
                    Math.max(0, Number(q.body.discountPercent) || 0)
                )
            };

            a.push(p);

            write(pf, a);

            s.status(201).json(p);
        })
);


/* =========================
   EDIT PRODUCT
========================= */

app.put(
    "/api/admin/products/:id",
    (q, s) =>
        admin(q, s, () => {

            const a = read(pf);

            const p = a.find(
                x =>
                    Number(x.id) ===
                    Number(q.params.id)
            );

            if (!p) {
                return s.status(404).json({
                    error: "محصول پیدا نشد."
                });
            }

            const old = Array.isArray(p.images)
                ? p.images
                : p.image
                    ? [p.image]
                    : [];

            const im = imgs(q.body, old);

            p.name = clean(
                q.body.name ?? p.name,
                150
            );

            p.price = Math.max(
                0,
                Number(q.body.price ?? p.price) || 0
            );

            p.stock = Math.max(
                0,
                Number(q.body.stock ?? p.stock) || 0
            );

            p.description = clean(
                q.body.description ??
                p.description
            );

            p.image = im.image;
            p.images = im.images;
            p.discountPercent = Math.min(
                100,
                Math.max(
                    0,
                    Number(q.body.discountPercent ?? p.discountPercent) || 0
                )
            );

            write(pf, a);

            s.json(p);
        })
);


/* =========================
   DELETE PRODUCT
========================= */

app.delete(
    "/api/admin/products/:id",
    (q, s) =>
        admin(q, s, () => {

            const id = Number(q.params.id);

            write(
                pf,
                read(pf).filter(
                    x => Number(x.id) !== id
                )
            );

            write(
                rf,
                read(rf).filter(
                    x => Number(x.productId) !== id
                )
            );

            s.json({
                ok: true
            });
        })
);


/* =========================
   ORDERS
========================= */

app.post("/api/orders", (q, s) => {

    const {
        items,
        phone,
        rubika,
        telegram
    } = q.body;

    if (!Array.isArray(items) || !items.length) {
        return s.status(400).json({
            error: "سبد خرید خالی است."
        });
    }

    if (!phone || (!rubika && !telegram)) {
        return s.status(400).json({
            error: "شماره تلفن و حداقل یکی از آیدی‌ها الزامی است."
        });
    }

    const products = read(pf);
    const oi = [];
    let total = 0;

    // First validate the complete cart.
    for (const x of items) {
        const requestedId = String(x?.id ?? "").trim();

        const p = products.find(z =>
            String(z?.id ?? "").trim() === requestedId
        );

        const qty = Math.max(1, Number(x?.qty) || 1);

        if (!p) {
            return s.status(400).json({
                error: "محصول پیدا نشد.",
                productId: x?.id ?? null
            });
        }

        if (Number(p.stock) < qty) {
            return s.status(400).json({
                error: "موجودی کافی نیست.",
                productId: p.id,
                available: Number(p.stock) || 0
            });
        }

        const originalPrice = Math.max(0, Number(p.price) || 0);
        const discountPercent = Math.min(
            100,
            Math.max(0, Number(p.discountPercent) || 0)
        );
        const finalPrice = Math.round(
            originalPrice * (1 - discountPercent / 100)
        );

        oi.push({
            id: p.id,
            name: p.name,
            price: finalPrice,
            originalPrice,
            discountPercent,
            qty
        });

        total += finalPrice * qty;
    }

    // Only after every item is valid, decrease stock.
    for (const item of oi) {
        const p = products.find(z =>
            String(z?.id ?? "").trim() === String(item.id).trim()
        );
        p.stock = Math.max(0, Number(p.stock) - item.qty);
    }

    write(pf, products);

    const orders = read(of);

    const order = {
        id: "GS-" + Date.now(),
        createdAt: new Date().toISOString(),
        phone: String(phone),
        rubika: String(rubika || ""),
        telegram: String(telegram || ""),
        items: oi,
        total,
        status: "جدید"
    };

    orders.unshift(order);
    write(of, orders);

    s.json({
        ok: true,
        orderId: order.id
    });
});

/* =========================
   ADMIN ORDERS
========================= */

app.get(
    "/api/admin/orders",
    (q, s) =>
        admin(q, s, () =>
            s.json(read(of))
        )
);


app.patch(
    "/api/admin/orders/:id",
    (q, s) =>
        admin(q, s, () => {

            let a = read(of);

            let o = a.find(
                x => x.id === q.params.id
            );

            if (!o) {
                return s.status(404).json({
                    error: "پیدا نشد"
                });
            }

            o.status = clean(
                q.body.status,
                40
            );

            write(of, a);

            s.json(o);
        })
);


/* =========================
   DELETE ORDER
========================= */

app.delete(
    "/api/admin/orders/:id",
    (q, s) =>
        admin(q, s, () => {

            write(
                of,
                read(of).filter(
                    x => x.id !== q.params.id
                )
            );

            s.json({
                ok: true
            });
        })
);


/* =========================
   CHANGE PASSWORD
========================= */

app.post(
    "/api/admin/password",
    (q, s) =>
        admin(q, s, () => {

            let x = read(sf);

            if (
                q.body.currentPassword !==
                (x.adminPass || "")
            ) {
                return s.status(400).json({
                    error:
                        "رمز فعلی اشتباه است."
                });
            }

            if (
                String(q.body.newPassword || "")
                    .length < 8
            ) {
                return s.status(400).json({
                    error:
                        "رمز جدید حداقل ۸ کاراکتر باشد."
                });
            }

            x.adminPass =
                String(q.body.newPassword);

            write(sf, x);

            s.json({
                ok: true
            });
        })
);


/* =========================
   START SERVER
========================= */

app.listen(
    PORT,
    HOST,
    () =>
        console.log(
            "GAME SHOP running on http://" +
            HOST +
            ":" +
            PORT
        )
);