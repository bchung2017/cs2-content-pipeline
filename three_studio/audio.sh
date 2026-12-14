#!/usr/bin/env bash
# Narration and sound effects from ElevenLabs, mixed onto out/film.mp4 with burned-in captions -> out/film_audio.mp4.
#   ./audio.sh gen   generate the audio into out/audio/ (spends credits; needs an ElevenLabs key, sent as xi-api-key)
#   ./audio.sh mix   mix what is in out/audio/ onto the picture (free, repeatable)
set -euo pipefail
cd "$(dirname "$0")"
VOICE=vKTPT0THaTJraigygFKb
A=out/audio
API=https://api.elevenlabs.io/v1
KEY=${ELEVENLABS_API_KEY:+-H "xi-api-key: $ELEVENLABS_API_KEY"}
post() { curl -sS --fail-with-body $KEY -H 'Content-Type: application/json' -o "$1" -X POST "$2" -d "$3"; }

if [ "${1:-}" = gen ]; then
  mkdir -p $A
  say() { post $A/$1.mp3 "$API/text-to-speech/$VOICE?output_format=mp3_44100_128" \
    "$(python3 -c 'import json,sys; print(json.dumps({"text": sys.argv[1], "model_id": "eleven_multilingual_v2", "voice_settings": {"speed": 1.2}}))' "$2")"; }
  sfx() { post $A/$1.mp3 "$API/sound-generation" \
    "$(python3 -c 'import json,sys; print(json.dumps({"text": sys.argv[2], "duration_seconds": float(sys.argv[1]), "prompt_influence": 0.5}))' "$2" "$3")"; }
  say line1 "1859: America produces two thousand barrels of oil. 1861: two million. How?"
  say line2 "The first wells had to be pumped. Twenty barrels a day."
  say line3 "Then one hit gas pressure and flowed three thousand a day. No pump."
  say line4 "But it came at a price..."
  sfx engine 3 "Old steam engine chugging slowly, wooden machinery creaking, rhythmic, outdoors"
  sfx gusher 6 "Deep ground rumble, then a powerful continuous roar of liquid blasting out of the earth under pressure, heavy spray"
  sfx explosion 4 "Massive fuel explosion, deep boom, then roaring fire, distant"
elif [ "${1:-}" = mix ]; then
  FONT=${FONT:-/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf}   # any bold .ttf; set FONT=... on other machines
  ffmpeg -v error -y -i out/film.mp4 -i $A/line1.mp3 -i $A/line2.mp3 -i $A/line3.mp3 -i $A/line4.mp3 \
    -i $A/engine.mp3 -i $A/gusher.mp3 -i $A/explosion.mp3 -filter_complex "
    [1]adelay=0:all=1[v1]; [2]adelay=5450:all=1[v2]; [3]adelay=7950:all=1[v3]; [4]adelay=11500:all=1[v4];
    [5]volume=0.22,afade=t=in:d=0.3,afade=t=out:st=2.3:d=0.5,adelay=5300:all=1[e];
    [6]volume=0.30,afade=t=in:d=0.4,afade=t=out:st=4.9:d=0.4,adelay=7700:all=1[g];
    [7]volume=0.95,adelay=13000:all=1[x];
    [v1][v2][v3][v4][e][g][x]amix=inputs=7:normalize=0,afade=t=out:st=14.2:d=0.8,alimiter=limit=0.95[a];
    [0:v]$(python3 captions.py "$FONT")[v]" \
    -map "[v]" -map "[a]" -c:v libx264 -crf 17 -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 192k -t 15 out/film_audio.mp4
  echo "wrote out/film_audio.mp4"
else
  echo "usage: $0 gen|mix"; exit 2
fi
