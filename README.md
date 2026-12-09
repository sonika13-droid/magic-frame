# Magic Frame

Magic Frame is a local webcam app. MediaPipe estimates hand landmarks in the browser, and a canvas applies the Paparazzi effect only inside the fingertip frame. Camera frames are processed on your device. The browser needs internet access to fetch the model on the first run.

## Run on Windows

From this folder, run:

```powershell
python -m http.server 8765 --bind 127.0.0.1
```

Open [Magic Frame](http://localhost:8765/) in Chrome or Edge, choose **Start camera**, and allow camera access.

Put your hands on opposite sides of the area you want to filter. The four thumb and index fingertips define the corners. Your other fingers can be open or curled. Move or rotate your hands to resize and tilt the effect. All hand-framed effects require both hands. Use **Snapshot** for a PNG or **Record** for a clip in the format supported by your browser. Clips include the loaded soundtrack when Beat Shutter has been initialized before recording.

## Tracking

Open **Options → Tracking overlay** to see whether each hand is detected. Circles show the exact fingertips used to place the frame, and the status line shows tracking FPS. The diagnostics stay out of contact sheets and gesture replays.

The preview shows the full camera frame by default. **Options → Fill Screen** crops it to the window. If the tracker sees fewer than two hands, the app can try a mirrored pass and recover a distinct second hand.

For a hands-on tracking check, try a stationary pose in normal light, move and rotate the frame, then briefly hide one hand. Repeat in dim light. The markers show whether tracking was lost or the four fingertips were too close together to form a frame.

## Scenes and capture

- **Portal Toss**: Make a frame and flick it sideways. Release your pose, then make a new two-hand frame around the moving portal to catch it.
- **Time Window**: Start two seconds in the past inside the frame. Rotate the thumb and index finger that opened the frame to scrub between roughly 0.15 and 4.3 seconds of recent footage. Give the camera a few seconds to fill the buffer.
- **Duet Frames**: Each person shows one hand. Once both hands are detected, two windows use different colors and change to a shared color when they overlap.
- **Through the Lens**: Reach across the window with a tracked hand. The filter renders behind a mask estimated from hand landmarks. Locking the frame leaves both hands free.
- **Portal Stamp**: Open the effect, then pinch your thumb and index finger together on both hands. The last framed moment stays on screen. Place up to six stamps and use **Clear stamps** to start over.
- **Time Twins**: Stretch a two-hand frame to show the recent past beside the live camera. Narrow it to blend the views.
- **Gesture Replay**: Choose **Arm replay**, perform a two-hand move, then lower both hands. **Download replay** saves up to five seconds of the composed camera view. Replays are silent.
- **Beat Shutter**: Choose **Load beat** and select a local audio file. The soundtrack pulses the frame on detected bass hits. Stretch the frame on a beat to briefly freeze and tint the footage inside it.
- **Contact sheet**: Arm the burst and hold a steady frame until the countdown starts. The app captures three stylized shots as a PNG strip. Choose **Download strip** when it finishes.

## Motion effects

- **Neon Echo** leaves a fading neon trail behind a moving frame.
- **RGB Split** offsets colors inside the frame.
- **Spotlight** dims everything outside the frame.
- **Lock frame** keeps the current shape in place while you move your hands away. Your camera stays live inside it.

Brief tracking gaps hold the current frame. The frame closes if either hand stays out of view. Motion effects and locked frames are included in snapshots and video recordings.

## Phone and GitHub Pages

Publish the root of the repository from **Settings → Pages → Deploy from a branch**, selecting **main** and **/(root)**. Open the resulting HTTPS address in Safari on iPhone or Chrome on Android, choose **Start camera**, and allow camera access. The hand model downloads on first use. Camera frames are processed on the phone.
