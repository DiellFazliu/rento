const { chromium } = require('playwright');
const readline = require('readline');
const fs = require('fs');
const path = require('path');

const screenshotsDir = path.join(process.cwd(), 'screenshots');
if (!fs.existsSync(screenshotsDir)) {
  fs.mkdirSync(screenshotsDir, { recursive: true });
  console.log(`📁 U krijua dosja: ${screenshotsDir}`);
}

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function askQuestion(query) {
  return new Promise((resolve) => rl.question(query, resolve));
}

(async () => {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage({ 
    viewport: { width: 1440, height: 900 }, 
    deviceScaleFactor: 2,
  });

  console.log('\n⏳ Duke hapur faqen...');
  await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);

  // Klikojmë në mes të faqes që të fokusohet dritarja për tastierën
  await page.mouse.click(720, 450);

  console.log('\n📌 Faqja u hap.');
  console.log('📌 Për të skrolluar në Chromium, mund të përdorësh:');
  console.log('   ⬇️  Tastin "Page Down" ose "Space" për të zbritur poshtë');
  console.log('   ⬆️  Tastin "Page Up" për të shkuar lart');
  console.log('   🖱️  Ose thjesht rrotullo miun (mouse wheel).');
  console.log('\n📌 Kur të jesh gati për screenshot, shtyp ENTER në këtë terminal.\n');

  let counter = 1;
  while (true) {
    const answer = await askQuestion(`📸 Shtyp ENTER për screenshot (ose "q" për të dalë): `);
    
    if (answer.toLowerCase().trim() === 'q') {
      break;
    }

    const filename = path.join(screenshotsDir, `manual-${String(counter).padStart(2, '0')}.png`);

    try {
      await page.screenshot({ 
        path: filename,
        scale: 'css',
      });
      console.log(`✅ U ruajt: ${filename}\n`);
      counter++;
    } catch (err) {
      console.error(`❌ Gabim gjatë ruajtjes së screenshot-it:`, err.message);
    }
  }

  await browser.close();
  rl.close();
})();