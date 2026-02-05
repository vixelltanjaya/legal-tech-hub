// --- IMPORTS ---
const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());

// ... (Rest of your DB and Express setup) ...

// --- RPA ROUTE: THE MIDDLEMAN ---
app.post('/api/check-ahu-real', async (req, res) => {
    const nama = req.body.nama;
    const singkat = req.body.singkat;

    console.log(`[RPA] Checking AHU for: ${nama}`);
    
    let browser;
    try {
        browser = await puppeteer.launch({
            headless: true, // "true" runs hidden. "false" opens a visible window (good for debugging).
            args: [
                '--no-sandbox', 
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--window-size=1280,800'
            ]
        });

        const page = await browser.newPage();
        
        // 1. Go to AHU
        await page.goto('https://ahu.go.id/sabh/perseroan/pesannama', { 
            waitUntil: 'networkidle2',
            timeout: 60000 
        });

        // 2. Type Inputs (Using the IDs you provided)
        // We wait for selector to ensure page is loaded
        await page.waitForSelector('#inputNama', { timeout: 10000 });
        await page.type('#inputNama', nama, { delay: 150 }); // Typing speed delay to look human

        await page.waitForSelector('#inputNamaSingkat');
        await page.type('#inputNamaSingkat', singkat, { delay: 150 });

        // 3. Click Order Button
        await page.waitForSelector('#order-name');
        await page.click('#order-name');

        // 4. WAIT FOR RESULT
        // We need to wait for the result modal/table to appear.
        // Usually AHU shows a loading spinner, then a result.
        
        // Strategy: Wait for a specific success or error element to appear in the DOM
        try {
            await page.waitForFunction(
                () => document.body.innerText.includes('Tersedia') || 
                      document.body.innerText.includes('Ditolak') ||
                      document.body.innerText.includes('Sudah dipakai'),
                { timeout: 15000 }
            );

            // 5. SCRAPE THE OUTPUT
            const pageContent = await page.content();
            
            let status = "UNKNOWN";
            let message = "Respon tidak dikenali.";

            if (pageContent.includes("Tersedia") || pageContent.includes("Dapat dipesan")) {
                status = "AVAILABLE";
                message = "Nama Tersedia di Database AHU.";
            } else if (pageContent.includes("Ditolak") || pageContent.includes("Sudah dipakai") || pageContent.includes("Mirip")) {
                status = "REJECTED";
                message = "Nama Ditolak / Sudah Ada.";
            }

            await browser.close();
            res.json({ status: status, msg: message, source: 'AHU_REAL' });

        } catch (timeoutError) {
            // Captcha or Timeout happened
            await browser.close();
            res.json({ status: "MANUAL_CHECK", msg: "Sistem AHU meminta verifikasi manual (Captcha). Hubungi Admin." });
        }

    } catch (error) {
        console.error("[RPA Error]", error);
        if (browser) await browser.close();
        res.status(500).json({ status: "ERROR", msg: "Koneksi ke AHU Gagal." });
    }
});