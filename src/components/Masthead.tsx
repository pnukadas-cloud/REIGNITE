import { PALETTE } from "@/lib/palette";

const PIXEL_GLYPHS: Record<string, string[]> = {
  R: [
    "#### ",
    "#####",
    "## ##",
    "## ##",
    "## ##",
    "#####",
    "#### ",
    "## ##",
    "## ##",
    "## ##",
  ],
  E: [
    " ####",
    "#####",
    "##   ",
    "##   ",
    "#### ",
    "#### ",
    "##   ",
    "##   ",
    "#####",
    " ####",
  ],
  I: [
    "##",
    "##",
    "##",
    "##",
    "##",
    "##",
    "##",
    "##",
    "##",
    "##",
  ],
  G: [
    " #### ",
    "######",
    "##  ##",
    "##    ",
    "##    ",
    "## ###",
    "## ###",
    "##  ##",
    "######",
    " #### ",
  ],
  N: [
    "##  ##",
    "##  ##",
    "### ##",
    "### ##",
    "######",
    "## ###",
    "## ###",
    "## ###",
    "##  ##",
    "##  ##",
  ],
  T: [
    "######",
    "######",
    "  ##  ",
    "  ##  ",
    "  ##  ",
    "  ##  ",
    "  ##  ",
    "  ##  ",
    "  ##  ",
    "  ##  ",
  ],
  ".": [
    "  ",
    "  ",
    "  ",
    "  ",
    "  ",
    "  ",
    "  ",
    "  ",
    "##",
    "##",
  ],
};

function buildGlyphGeometry(rows: string[]) {
  const height = rows.length;
  const width = rows[0]?.length ?? 2;
  const faceSegments: string[] = [];
  const bevelSegments: string[] = [];

  for (let r = 0; r <= height; r++) {
    let c = 0;
    while (c < width) {
      const on = r < height && rows[r][c] === "#";
      const above = r > 0 && rows[r - 1][c] === "#";

      if (on) {
        const start = c;
        while (c < width && r < height && rows[r][c] === "#") c++;
        const len = c - start;
        // Extend slightly downward only into filled/beveled pixels to prevent zoom seams.
        const hasBelow =
          r + 1 < height
            ? rows[r + 1].slice(start, c).includes("#")
            : true;
        const h = hasBelow ? 1.03 : 1;
        faceSegments.push(`M${start} ${r}h${len}v${h}h-${len}z`);
      } else if (above) {
        const start = c;
        while (
          c < width &&
          !(r < height && rows[r][c] === "#") &&
          rows[r - 1][c] === "#"
        ) {
          c++;
        }
        const len = c - start;
        bevelSegments.push(`M${start} ${r}h${len}v1h-${len}z`);
      } else {
        c++;
      }
    }
  }

  return {
    cols: width,
    facePath: faceSegments.join(""),
    bevelPath: bevelSegments.join(""),
  };
}

const WORDMARK_CHARS = "REIGNITE.".split("").map((ch, idx) => ({
  ch,
  idx,
  isDot: ch === ".",
  ...buildGlyphGeometry(PIXEL_GLYPHS[ch] ?? PIXEL_GLYPHS["."]),
}));

export function Masthead() {
  return (
    <section aria-label="REIGNITE" className="pt-7 sm:pt-10">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-champagne">
        <span className="inline-flex flex-wrap items-center gap-2 font-mono">
          <span className="w-2 h-2 rounded-full bg-gold shrink-0" />
          <span className="text-ivory">IEEE Computer Society</span>
          <span className="text-champagne/60">×</span>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-ink/90 border border-copper/45">
            <img
              src="/brand/gitam-cse-crest.png"
              alt="GITAM School of Computer Science and Engineering"
              className="w-4 h-4 object-contain shrink-0"
            />
            <span className="text-ivory text-[11px] sm:text-xs font-medium tracking-wide">
              GITAM · School of CSE
            </span>
          </span>
          <span className="hidden sm:inline text-champagne/60">present</span>
        </span>
        <span className="hidden sm:inline font-mono text-xs text-champagne/60">
          Live auditorium quiz
        </span>
      </div>

      <div className="masthead-stage relative mt-12 sm:mt-[max(2.5rem,4.2vw)] pb-1">
        {/* Clean asymmetric auditorium follow-spot behind the fox */}
        <div
          aria-hidden
          className="pointer-events-none absolute right-[-2%] sm:right-[2%] bottom-[-8%] w-44 h-44 sm:w-80 sm:h-80 rounded-full bg-gold/18 blur-3xl"
        />

        <h1
          className="wordmark select-none relative z-[1] flex flex-nowrap items-end"
          aria-label="REIGNITE"
        >
          {WORDMARK_CHARS.map(({ ch, idx, isDot, cols, facePath, bevelPath }) => (
            <span
              key={`${ch}-${idx}`}
              aria-hidden
              className={`wordmark-letter shrink-0 ${isDot ? "wordmark-dot" : ""}`}
              style={{ animationDelay: `${idx * 40}ms` }}
            >
              <svg
                viewBox={`0 0 ${cols} 11`}
                style={{ width: `${cols * 0.1}em`, height: "1.1em" }}
                className="block overflow-visible"
              >
                {bevelPath ? (
                  <path
                    d={bevelPath}
                    fill={isDot ? PALETTE.copper : PALETTE.gold}
                  />
                ) : null}
                {facePath ? (
                  <path
                    d={facePath}
                    fill={isDot ? PALETTE.gold : PALETTE.ivory}
                  />
                ) : null}
              </svg>
            </span>
          ))}
        </h1>

        <img
          src="/brand/mascot-cutout.png"
          alt="The REIGNITE fox in an IEEE CS GITAM varsity jacket"
          className="fox-step z-10 absolute right-[-4%] sm:right-[0%] bottom-[-6px] h-[185%] sm:h-[120%] w-auto object-contain select-none pointer-events-none drop-shadow-[0_24px_30px_rgba(0,0,0,0.85)]"
          draggable={false}
        />
      </div>
    </section>
  );
}
