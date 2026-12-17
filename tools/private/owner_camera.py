"""Local owner-only comparison. No network, recording, identification or authentication."""
import sys
import json
import time
from pathlib import Path
import cv2
import numpy as np

cv2.setNumThreads(1)
ROOT = Path(__file__).resolve().parent
LIMIT = 0.55

def models():
    return (cv2.FaceDetectorYN.create(str(ROOT / "detector.onnx"), "", (320, 240), 0.85),
            cv2.FaceRecognizerSF.create(str(ROOT / "recognizer.onnx"), ""))

def unit(v):
    a = np.asarray(v, dtype=np.float32).reshape(-1)
    if a.size != 128 or not np.isfinite(a).all() or np.linalg.norm(a) < 0.0001:
        raise ValueError("Invalid template")
    return a / np.linalg.norm(a)

def consistent(samples, candidate):
    return all(float(np.dot(s, candidate)) >= LIMIT for s in samples)

def sample(frame, detector, recognizer):
    height, width = frame.shape[:2]
    scale = 320 / width
    small = cv2.resize(frame, (320, max(1, round(height * scale))))
    detector.setInputSize((small.shape[1], small.shape[0]))
    _, faces = detector.detect(small)
    if faces is None or len(faces) != 1:
        return None, "Exactly one face must be visible"
    face = faces[0].copy()
    if min(face[:2]) < 0 or min(face[2:4]) < 66 or face[0]+face[2]>320 or face[1]+face[3]>small.shape[0]:
        return None, "Move closer and center your face"
    face[:14] /= scale
    crop = recognizer.alignCrop(frame, face)
    if crop.mean()<38 or crop.mean()>224 or cv2.Laplacian(crop, cv2.CV_64F).var()<25:
        return None, "Improve lighting and hold still"
    return unit(recognizer.feature(crop)), "Ready"

def run(enroll):
    detector, recognizer = models()
    window = "AUREX - Camera ON"
    cap = cv2.VideoCapture(0, cv2.CAP_DSHOW)
    samples = []
    try:
        if not cap.isOpened():
            raise RuntimeError("Camera unavailable")
        cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
        cv2.namedWindow(window, cv2.WINDOW_AUTOSIZE)
        deadline = time.monotonic() + 75
        last = 0.0
        msg = "Only the owner should be in view"
        target = 3 if enroll else 2
        while time.monotonic() < deadline:
            ok, frame = cap.read()
            if not ok:
                raise RuntimeError("Camera unavailable")
            shown = cv2.resize(cv2.flip(frame, 1), (640, 480))
            cv2.rectangle(shown, (0,0), (640,82), (25,15,8), -1)
            action = "Enroll owner" if enroll else "Check owner"
            for i, label in enumerate([f"CAMERA ON   |   {action}   {len(samples)}/{target}", msg, "SPACE to sample     ESC to cancel"]):
                cv2.putText(shown,label,(12,21+25*i),cv2.FONT_HERSHEY_SIMPLEX,0.55,(248,237,145),1,cv2.LINE_AA)
            cv2.imshow(window, shown)
            key = cv2.waitKey(30)&255
            if key==27 or cv2.getWindowProperty(window,cv2.WND_PROP_VISIBLE)<1:
                return []
            if key!=32 or time.monotonic()-last<0.8:
                continue
            last=time.monotonic()
            value,msg=sample(frame,detector,recognizer)
            if value is None:
                continue
            if not consistent(samples,value):
                return []
            samples.append(value)
            if len(samples)==target:
                return [x.tolist() for x in samples]
            msg="Turn slightly, then press SPACE again"
        return []
    finally:
        cap.release()
        cv2.destroyAllWindows()

if __name__ == "__main__":
    if sys.argv[1:] == ["--test"]:
        d,r=models()
        blank=np.zeros((240,320,3),np.uint8)
        if sample(blank,d,r)[0] is not None:
            raise AssertionError("Blank frame accepted")
        if r.feature(blank[:112,:112].copy()).size!=128:
            raise AssertionError("Unexpected embedding")
        v=unit(np.arange(128))
        if not consistent([v],v) or consistent([v],-v):
            raise AssertionError("Comparison failed")
        print("Local detector, recognizer and synthetic checks passed")
    elif sys.argv[1:] in (["--enroll"],["--check"]):
        print(json.dumps(run(sys.argv[1]=="--enroll"),allow_nan=False))
