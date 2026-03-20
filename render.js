const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const OUTPUT_DIR = path.join(__dirname, 'frames');
const OUTPUT_VIDEO = path.join(__dirname, 'output.mp4');
const TEMPLATE_PATH = `file://${path.join(__dirname, 'template.html')}`;
const AUDIO_PATH = path.join(__dirname, 'audio.mp3');

// Video Configuration
const CONFIG = {
    fps: 30,
    durationInSeconds: 3, // Generating a 3-second video
    width: 1920,
    height: 1080,
    hasAudio: true
};

const totalFrames = CONFIG.fps * CONFIG.durationInSeconds;

async function render() {
    console.log('🚀 Starting Mini Rendering Engine...');
    
    // 1. Clean up old frames directory
    if (fs.existsSync(OUTPUT_DIR)) {
        fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });
    }
    fs.mkdirSync(OUTPUT_DIR);
    
    // 2. Launch headless browser
    console.log('🌐 Launching headless browser...');
    const browser = await puppeteer.launch();
    const page = await browser.newPage();
    
    // 3. Set exact viewport size
    await page.setViewport({ width: CONFIG.width, height: CONFIG.height });
    
    // 4. Load the template
    console.log(`📄 Loading template...`);
    await page.goto(TEMPLATE_PATH, { waitUntil: 'networkidle0' });

    // Wait until React mounts and exposes window.setFrame
    await page.waitForFunction('window.reactReady === true');

    console.log(`📸 Starting frame extraction. Total frames to render: ${totalFrames}`);

    // 5. The Core Loop: Extracting Frames
    for (let frame = 0; frame <= totalFrames; frame++) {
        // Execute the setFrame function inside the browser
        await page.evaluate((currentFrame, total) => {
            window.setFrame(currentFrame, total);
        }, frame, totalFrames);

        // Define padded frame number (e.g., "0000", "0001", ... "0090")
        const framePad = String(frame).padStart(4, '0');
        const framePath = path.join(OUTPUT_DIR, `frame_${framePad}.png`);

        // Take a screenshot of the frame
        await page.screenshot({ path: framePath });
        
        // Progress logger
        process.stdout.write(`\rRendered frame ${frame}/${totalFrames}`);
    }

    console.log('\n✅ All frames extracted. Closing browser...');
    await browser.close();

    // 6. Stitching with FFmpeg
    console.log('🎬 Attempting to stitch frames into MP4 using FFmpeg...');
    try {
        let ffmpegCmd;
        if (CONFIG.hasAudio && fs.existsSync(AUDIO_PATH)) {
            console.log('🎵 Audio track detected, adding to video...');
            ffmpegCmd = `ffmpeg -y -framerate ${CONFIG.fps} -i "${path.join(OUTPUT_DIR, 'frame_%04d.png')}" -i "${AUDIO_PATH}" -c:v libx264 -pix_fmt yuv420p -c:a aac -shortest "${OUTPUT_VIDEO}"`;
        } else {
            console.log('🔇 No audio track found, generating silent video...');
            ffmpegCmd = `ffmpeg -y -framerate ${CONFIG.fps} -i "${path.join(OUTPUT_DIR, 'frame_%04d.png')}" -c:v libx264 -pix_fmt yuv420p "${OUTPUT_VIDEO}"`;
        }
        
        execSync(ffmpegCmd, { stdio: 'inherit' });
        console.log(`🎉 Success! Video saved to: ${OUTPUT_VIDEO}`);
    } catch (e) {
        console.error('❌ Failed to convert images to video. Do you have FFmpeg installed on your machine?', e.message);
    }
}

render().catch(console.error);
