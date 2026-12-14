# Prints the ffmpeg drawtext chain for the captions. Times are film seconds, taken from where each narration line
# starts in the mix and the pauses inside it.
import sys

CAPTIONS = [
    (0.00, 1.30, "1859: America produces"),
    (1.30, 2.95, "2,000 barrels of oil."),
    (3.05, 3.95, "1861: 2 million."),
    (4.05, 5.20, "How?"),
    (5.45, 6.00, "The first wells"),
    (6.00, 6.75, "had to be pumped."),
    (6.90, 7.75, "20 barrels a day."),
    (7.95, 9.05, "Then one hit gas pressure"),
    (9.05, 10.45, "and flowed 3,000 a day."),
    (10.57, 11.30, "No pump."),
    (11.50, 12.90, "But it came at a price..."),
]
font = sys.argv[1]
esc = lambda s: s.replace("\\", "\\\\").replace(":", "\\:").replace(",", "\\,").replace("'", "")
print(",".join(
    f"drawtext=fontfile={font}:text='{esc(text)}':fontsize=68:fontcolor=white:borderw=6:bordercolor=black@0.9"
    f":x=(w-text_w)/2:y=h*0.60:enable='between(t\\,{a}\\,{b})'" for a, b, text in CAPTIONS))
