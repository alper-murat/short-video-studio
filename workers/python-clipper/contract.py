"""Faz 2 Python Clipper Worker — Ortak TimelineSpec v1.0 Sözleşmesi."""

from typing import Literal, Optional
from pydantic import BaseModel, Field


class WordTimestamp(BaseModel):
    text: str
    startSec: float
    endSec: float
    emphasis: bool = False


class VisualSegment(BaseModel):
    sceneId: str
    orderIndex: int
    sourceType: Literal["ai_video", "stock_video", "user_clip", "image_motion"] = "user_clip"
    src: str
    startSec: float
    endSec: float
    transitionIn: Literal["cut", "crossfade", "zoom_in", "whip_pan"] = "cut"
    hasNativeSfx: bool = True
    sfxGainDb: float = -18.0


class ClipRequest(BaseModel):
    sourceVideoPath: str
    language: str = "tr"
    maxClips: int = Field(default=3, ge=1, le=10)
    minDurationSec: int = 25
    maxDurationSec: int = 60
    enableActiveSpeakerReframe: bool = True
    enableSplitScreenOnOverlap: bool = True
