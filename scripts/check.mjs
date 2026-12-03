const t = Date.now();
try {
  const loader = await import("../src/loader.js");
  const cfgs = await import("../src/config.js");
  const menu = await import("../src/menu.js");
  console.log("loader:", Object.keys(loader).slice(0, 5).join(", "));
  console.log("config BOT_NAME/PREFIX:", cfgs.BOT_NAME, cfgs.PREFIX);
  console.log("menu:", Object.keys(menu).slice(0, 5).join(", "));
  console.log("OK em", Date.now() - t, "ms");
  process.exit(0);
} catch (e) {
  console.error("FAIL:", e.message);
  process.exit(1);
}

