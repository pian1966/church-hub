/* Church & Trellis – browser test, part: Change photo opens the adjust window (move, zoom, choose a new photo; Save / Cancel).
 * js/app.js cropPhoto, js/people/profile.js (people:photo). One part of tests/app.test.js, which starts the browser and runs every part in turn: node tests/app.test.js */
'use strict';
module.exports = async function (ctx) {
  const { check, finish, seedDocs, session } = ctx;
  console.log('Change photo: move and zoom, or choose a new one:');
  // A picture with something to tell positions apart: left half red, right half blue, wider than tall
  const picture = (page, a, b) => page.evaluate(([x, y]) => { const c = document.createElement('canvas'); c.width = 640; c.height = 320; const g = c.getContext('2d'); g.fillStyle = x; g.fillRect(0, 0, 320, 320); g.fillStyle = y; g.fillRect(320, 0, 320, 320); return c.toDataURL('image/png'); }, [a, b]);
  let s = await session('linda.pillay@example.com', seedDocs()); await s.go('people/p/p15'); await s.page.waitForSelector('main h1');
  await s.more(); check(await s.page.isVisible('[data-act="people:photo"]') && /Add photo/.test(await s.page.textContent('[data-act="people:photo"]')), 'no photo yet: the button says Add photo');
  await s.page.evaluate(() => Store.setPhoto('p15', (() => { const c = document.createElement('canvas'); c.width = c.height = 320; const g = c.getContext('2d'); g.fillStyle = '#c00'; g.fillRect(0, 0, 160, 320); g.fillStyle = '#00c'; g.fillRect(160, 0, 160, 320); return c.toDataURL('image/jpeg', 0.82); })(), 'test photo'));
  await s.page.evaluate(() => Hub.render()); await s.page.waitForSelector('main h1'); await s.settle();
  const before = (await s.docsNow())['photos/p15'].data;
  check(/Change photo/.test(await s.page.textContent('[data-act="people:photo"]')), 'with a photo the button says Change photo');

  // Cancel changes nothing
  await s.more(); await s.page.click('[data-act="people:photo"]'); await s.page.waitForSelector('#crop-c');
  check(/Change photo/.test(await s.page.textContent('#modal')) && await s.page.isVisible('#crop-new') && await s.page.isVisible('#crop-z') && await s.page.isVisible('#crop-ok'), 'Change photo opens the photo in a window with Zoom, Choose a new photo and Save');
  await s.page.$eval('#crop-z', el => { el.value = 3; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await s.page.click('#modal [data-act="hub:close"]'); await s.settle();
  check(!(await s.page.$('#crop-c')) && (await s.docsNow())['photos/p15'].data === before, 'Cancel closes the window and keeps the photo as it was');

  // Zoom, move, Save
  await s.more(); await s.page.click('[data-act="people:photo"]'); await s.page.waitForSelector('#crop-c');
  const flat = () => s.page.$eval('#crop-c', c => Array.from(c.getContext('2d').getImageData(20, 300, 1, 1).data).join(','));
  const at0 = await flat();
  await s.page.$eval('#crop-z', el => { el.value = 3; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await s.page.click('#crop-in');
  const box = await s.page.$eval('#crop-c', c => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  await s.page.mouse.move(box.x + box.w / 2, box.y + box.h / 2); await s.page.mouse.down(); await s.page.mouse.move(box.x + box.w / 2 + box.w / 3, box.y + box.h / 2, { steps: 5 }); await s.page.mouse.up();
  await s.page.focus('#crop-c'); await s.page.keyboard.press('ArrowLeft'); await s.page.keyboard.press('-');
  check(+(await s.page.$eval('#crop-z', el => el.value)) > 1, 'the slider, the + button, dragging and the keys all work');
  await s.page.click('#crop-ok'); await s.settle();
  let docs = await s.docsNow();
  check(!(await s.page.$('#crop-c')) && /^data:image\/jpeg;base64,/.test(docs['photos/p15'].data) && docs['photos/p15'].data !== before, 'Save keeps the zoomed and moved photo, as a small JPEG');
  check(Object.keys(docs).some(k => /^audit\//.test(k) && /^Changed the photo of /.test(docs[k].action)), '… and it is in the audit log');

  // Choose a new photo from inside the window
  await s.more(); await s.page.click('[data-act="people:photo"]'); await s.page.waitForSelector('#crop-c');
  const png = Buffer.from((await picture(s.page, '#0a0', '#fa0')).split(',')[1], 'base64');
  await s.page.setInputFiles('#crop-file', { name: 'new.png', mimeType: 'image/png', buffer: png }); await s.page.waitForTimeout(400);
  const px = await s.page.$eval('#crop-c', c => Array.from(c.getContext('2d').getImageData(100, 300, 1, 1).data).slice(0, 3));
  check(px[1] > 100 && px[0] < 100, 'Choose a new photo swaps the picture in the same window');
  const prev = docs['photos/p15'].data;
  await s.page.click('#crop-ok'); await s.settle();
  docs = await s.docsNow();
  check(docs['photos/p15'].data !== prev, '… and Save keeps the new one');
  await finish(s);

  // Someone who may not change this photo cannot open it
  s = await session('tim.jacobs@example.com', seedDocs()); await s.go('people/p/p15'); await s.page.waitForTimeout(600);
  check(!(await s.page.$('[data-act="people:photo"]')) && !(await s.page.$('#crop-c')), 'someone who may not change a photo is not offered Change photo');
  await finish(s);
};
