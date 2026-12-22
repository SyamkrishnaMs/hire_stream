"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  RefreshCw,
  VideoOff,
} from "lucide-react";

interface LivePhotoCaptureProps {
  value: string;
  onChange: (dataUrl: string) => void;
}

/**
 * Webcam live selfie capture widget used on the Interviewer sign-in page.
 * Captures a JPEG data URL and stops the camera stream immediately afterward.
 */
export function LivePhotoCapture({ value, onChange }: LivePhotoCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  function stopStream() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {
        // Autoplay may be handled by the browser attribute
      });
    }
  }, [cameraActive]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  async function handleStartCamera() {
    setCameraError(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraError(
        "Camera access is not supported in this browser. Use a modern browser over HTTPS or localhost."
      );
      return;
    }

    setStarting(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });

      streamRef.current = stream;
      setCameraActive(true);
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setCameraError(
          "Camera permission was denied. Please allow camera access in your browser settings and try again."
        );
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setCameraError("No camera device was found on this computer.");
      } else {
        setCameraError(
          "Unable to start the camera. Please close other apps using it and try again."
        );
      }
    } finally {
      setStarting(false);
    }
  }

  function handleCapturePhoto() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError("Camera feed is still loading. Please try again.");
      return;
    }

    const canvas = document.createElement("canvas");
    const maxWidth = 640;
    const scale =
      video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setCameraError("Unable to capture photo in this browser.");
      return;
    }

    // Mirror horizontally to match the selfie preview
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    stopStream();
    onChange(dataUrl);
  }

  function handleRetake() {
    onChange("");
    handleStartCamera();
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="block text-sm font-medium text-slate-700">
          Live Verification Photo
        </span>
        {value && (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Captured
          </span>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
        {value ? (
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={value}
              alt="Captured interviewer verification photo"
              className="w-full h-44 object-cover"
            />
            <button
              type="button"
              onClick={handleRetake}
              className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white text-xs font-semibold backdrop-blur-sm transition"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retake</span>
            </button>
          </div>
        ) : cameraActive ? (
          <div className="relative bg-slate-950">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-48 object-cover -scale-x-100"
            />
            <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-600/90 text-white text-[10px] font-bold tracking-wider uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
              Live
            </span>
            <div className="absolute bottom-2.5 inset-x-0 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleCapturePhoto}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-md transition"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Capture Photo</span>
              </button>
              <button
                type="button"
                onClick={stopStream}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-slate-900/80 hover:bg-slate-900 text-white text-xs font-semibold backdrop-blur-sm transition"
              >
                <VideoOff className="h-3.5 w-3.5" />
                <span>Cancel</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="p-5 flex flex-col items-center justify-center text-center gap-2.5 border border-dashed border-slate-300 m-2 rounded-lg bg-white/80">
            <div className="h-10 w-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Camera className="h-5 w-5" />
            </div>
            <p className="text-xs text-slate-500 max-w-xs">
              Take a live selfie with your camera to verify your identity before
              signing in.
            </p>
            <button
              type="button"
              onClick={handleStartCamera}
              disabled={starting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white text-xs font-semibold shadow-sm transition"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>{starting ? "Opening Camera..." : "Open Camera"}</span>
            </button>
          </div>
        )}
      </div>

      {cameraError && (
        <p className="text-xs text-red-600">{cameraError}</p>
      )}
    </div>
  );
}
