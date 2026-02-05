const express = require('express');
const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const path = require('path');
const app = express();
const port = 3000; // Local port

puppeteer.use(StealthPlugin());

// --- MIDDLEWARE ---
app.use(express.static('public'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// --- ROUTES ---
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public/index.html')));
app.get('/check', (req, res) => res.sendFile(path.join(__dirname, 'public/cek-nama.html')));

// --- MOCK SHADOW API (No Database needed for local test) ---
app.post('/api/shadow-log', (req, res) => {
    console.log("📝 [Shadow Log] Captured Data:", req.body);
    res.json({ status: 'captured (local mode)' });
});

// --- THE RPA ENGINE (Visual Mode) ---
app.post('/api/check-ahu-real', async (req, res) => {
    const { nama, singkat } = req.body;
    console.log(`🤖 [RPA] Starting Visual Browser for: ${nama}`);

    let browser;
    try {
        // LAUNCH VISIBLE BROWSER
        browser = await puppeteer.launch({
            headless: false, // <--- TRUE: You see the browser!
            executablePath: null, // Uses your local Chrome/Chromium
            args: ['--start-maximized'] 
        });

        const page = await browser.newPage();
        
        // 1. Go to AHU
        await page.goto('https://ahu.go.id/sabh/perseroan/pesannama', { waitUntil: 'networkidle2' });

        // 2. Type Inputs
        // (We assume the user input is clean)
        await page.waitForSelector('#inputNama');
        await page.type('#inputNama', nama, { delay: 100 }); // Slow typing to look human

        await page.waitForSelector('#inputNamaSingkat');
        await page.type('#inputNamaSingkat', singkat, { delay: 100 });

        // 3. Click Order
        console.log("👆 Clicking Order Button...");
        await page.click('#order-name');

        // 4. Wait for Result (Wait for the text "Tersedia" or "Ditolak" or "Captcha")
        // We wait up to 10 seconds for the UI to change
        try {
            await page.waitForFunction(
                () => document.body.innerText.includes('Tersedia') || 
                      document.body.innerText.includes('Ditolak') || 
                      document.body.innerText.includes('Sudah dipakai'),
                { timeout: 10000 }
            );
            
            const content = await page.content();
            let status = "UNKNOWN";
            let msg = "Tidak ada respon dari AHU.";

            if (content.includes("Tersedia") || content.includes("Dapat dipesan")) {
                status = "AVAILABLE";
                msg = "Nama Tersedia!";
            } else if (content.includes("Ditolak") || content.includes("Sudah dipakai")) {
                status = "REJECTED";
                msg = "Nama Ditolak / Sudah Ada.";
            }

            console.log(`✅ Result Found: ${status}`);
            await browser.close();
            res.json({ status, msg });

        } catch (e) {
            console.log("⚠️ Captcha or Timeout detected.");
            await browser.close();
            // If timeout, it usually means Captcha blocked us or site is slow
            res.json({ status: "MANUAL_CHECK", msg: "Verifikasi Manual Diperlukan (Captcha)." });
        }

    } catch (error) {
        console.error("❌ RPA Error:", error);
        if (browser) await browser.close();
        res.status(500).json({ status: "ERROR", msg: "Error Browser." });
    }
});

app.listen(port, () => {
    console.log(`🚀 Local Test Server running at http://localhost:${port}`);
    console.log(`Go to http://localhost:${port}/check to test the RPA`);
});