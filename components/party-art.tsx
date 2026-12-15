import { useId } from "react";
import {
  stickerColors,
  stickerDefaults,
  stickerImagePath,
  type StickerColor,
} from "@/lib/party";

// Gauntlet's lettering shares a baseline at 164 and a common x-height of 108.
const tee =
  "M0 56C20 54 41 38 51 14H56V56H86V61H56V139C56 153 59 158 66 158C78 158 84 145 84 129H89C89 153 78 167 53 167C25 167 13 155 13 131V61H0Z";

export function Wordmark() {
  return (
    <svg
      className="gauntlet-mark"
      viewBox="0 0 900 236"
      role="img"
      aria-label="Gauntlet"
    >
      <g fill="currentColor" fillRule="evenodd">
        <path d="M162 85V89C152 89 150 92 150 103V163H146C139 149 132 151 118 158C105 165 94 168 77 168C33 168 4 140 4 90C4 37 41 5 92 5C125 5 150 18 150 40C150 55 139 64 125 64A22 22 0 1 1 128 20C119 13 107 10 94 10C65 10 59 41 59 88C59 140 63 163 85 163C100 163 104 152 104 135V105C104 91 101 89 84 89V85Z" />
        <path
          transform="translate(162)"
          d="M64 102V79C64 62 59 57 48 57C38 57 28 60 23 65C37 61 46 69 46 79C46 89 38 96 27 96C16 96 8 89 8 79C8 62 30 53 54 53C90 53 106 64 106 94V144C106 157 110 161 118 160V164C94 169 72 166 66 150C61 162 48 167 34 167C13 167 2 155 2 138C2 109 27 106 64 102ZM64 106C49 108 44 112 44 136C44 153 46 158 52 158C59 158 64 149 64 136Z"
        />
        <path
          transform="translate(278)"
          d="M0 56H51V138C51 153 54 157 61 157C70 157 78 142 78 122V73C78 63 77 60 67 60V56H120V147C120 157 121 160 131 160V164H79V145C73 160 62 167 43 167C21 167 9 156 9 130V73C9 63 8 60 0 60Z"
        />
        <path
          transform="translate(410)"
          d="M0 56H52V75C58 60 71 53 89 53C111 53 122 67 122 89V148C122 158 124 160 131 160V164H72V160C79 160 80 158 80 148V83C80 68 78 63 71 63C60 63 53 80 53 99V148C53 158 54 160 61 160V164H0V160C9 160 10 158 10 148V74C10 63 9 60 0 60Z"
        />
        <path transform="translate(533)" d={tee} />
        <path
          transform="translate(624)"
          d="M0 10Q25 10 54 3V148Q54 160 64 160V164H0V160Q11 160 11 148V28Q11 14 0 14Z"
        />
        <path
          transform="translate(690)"
          d="M45 109C45 149 49 161 67 161C87 161 102 146 107 126L112 127C107 152 88 167 59 167C24 167 0 149 0 110C0 74 24 53 59 53C95 53 113 74 113 109ZM45 104H72C72 67 70 57 59 57C48 57 45 69 45 104Z"
        />
        <path transform="translate(806)" d={tee} />
      </g>
      <g className="traces" fill="none" strokeLinecap="round" strokeWidth="12">
        <path stroke="#ec402d" pathLength="1" d="M175 19H486Q509 19 509 36" />
        <path stroke="currentColor" pathLength="1" d="M175 36H484" />
        <path
          stroke="#ec402d"
          pathLength="1"
          d="M744 16H705A10 10 0 0 0 705 36H812"
        />
        <path stroke="currentColor" pathLength="1" d="M765 16H829" />
        <path
          stroke="currentColor"
          pathLength="1"
          d="M13 187H395Q410 187 421 201L430 212Q439 224 454 224H886"
        />
        <path
          stroke="#ec402d"
          pathLength="1"
          d="M13 206H387Q398 206 407 221M443 190Q452 205 466 205H886"
        />
        <path stroke="#ffa251" pathLength="1" d="M13 224H382M470 186H886" />
      </g>
    </svg>
  );
}

const colors = [
  "#fc8041",
  "#ea5141",
  "#faaa38",
  "#ed7693",
  "#85b480",
  "#9e8bce",
  "#e9a359",
  "#5fa8ab",
];
const cream = "#fff2c8";
const coal = "#171012";

export function PlayerEmblem({
  name,
  index,
  color,
  showFallback = true,
  cutout = false,
}: {
  name?: string;
  index: number;
  color?: StickerColor;
  showFallback?: boolean;
  cutout?: boolean;
}) {
  const filterId = useId();
  const key = name?.trim().toLowerCase() ?? "";
  const defaultColor = stickerDefaults.get(key);
  if (!defaultColor) {
    return color || showFallback ? (
      <Emblem index={index} outline={color && stickerColors[color]} />
    ) : null;
  }
  return (
    <svg
      aria-hidden="true"
      className="player-sticker"
      width="100"
      height="100"
      viewBox="-2 -2 104 104"
    >
      <defs>
        <filter
          id={filterId}
          colorInterpolationFilters="sRGB"
          primitiveUnits="userSpaceOnUse"
        >
          <feMorphology
            in="SourceAlpha"
            operator="dilate"
            radius="1"
            result="silhouette"
          />
          <feFlood
            floodColor={cutout ? "white" : stickerColors[color ?? defaultColor]}
          />
          <feComposite in2="silhouette" operator="in" result="outline" />
          {/* Cover the white rim baked into the photo while preserving its interior colors. */}
          <feMorphology in="SourceAlpha" operator="erode" radius="2.5" />
          <feComposite in="SourceGraphic" operator="in" />
          <feComposite in2="outline" operator="over" />
        </filter>
      </defs>
      <image
        width="100"
        height="100"
        href={stickerImagePath(key)}
        filter={`url(#${filterId})`}
      />
    </svg>
  );
}

// Each seat keeps its symbol and ink pairing when the standings reorder.
export function Emblem({
  index = 0,
  outline,
}: {
  index?: number;
  outline?: string;
}) {
  const ink = colors[index % colors.length];
  const accent =
    colors[(index + 3 + Math.floor(index / colors.length)) % colors.length];
  const glyph = index % 8;
  return (
    <svg
      aria-hidden
      className="emblem"
      viewBox="-58 -58 116 116"
      fill={ink}
      stroke={outline ?? cream}
      strokeWidth="2.4"
      strokeLinejoin="round"
      style={{ animationDelay: -index * 0.7 + "s" }}
    >
      {glyph === 6 && (
        <g>
          <path
            d="M-5 -27 C-21 -56 -58 -44 -49 -18 Q-70 3 -43 19 Q-40 54 -6 40 Q24 61 39 29 Q62 19 44 -10 Q51 -48 15 -37Z"
            transform="scale(.88)"
          />
          <path
            d="M-42 12Q-16 -15 -18 -32Q12 -34 17 -18T36 17Q14 15 9 34T-42 12"
            fill={accent}
          />
          <path d="M-12 -34Q-7 -56 12 -52L2 -32Z" fill="#52956b" />
        </g>
      )}
      {glyph === 7 && (
        <g>
          <path d="M-35 -34L-11 -21 0 -49 11 -21 35 -34 42 10 0 49 -42 10Z" />
          <path d="M-42 10L0 36 42 10 0 49Z" fill={accent} />
          <circle cx="-35" cy="-36" r="6" fill={accent} />
          <circle cx="35" cy="-36" r="6" fill={accent} />
          <circle cy="-49" r="6" />
        </g>
      )}
      {glyph === 0 && (
        <g transform="rotate(-32)">
          <circle r="37" />
          <circle r="31" stroke={accent} strokeWidth="6" fill="none" />
          <path
            d="M-34 -14C-83 -9 -46 16 0 16S83 -9 34 -14L37 -5C64 3 -64 3 -37 -5Z"
            fill={cream}
          />
          <circle cx="34" cy="-34" r="6" fill={accent} />
        </g>
      )}
      {glyph === 1 && (
        <g>
          <path d="M0 48Q-58 17 -39 -28L-15 -11L0 -52L15 -11L39 -28Q58 17 0 48Z" />
          <path d="M0 48Q-33 21 -31 -5L0 14L31 -5Q33 21 0 48Z" fill={accent} />
          <path
            d="M0 50V24M-35 40Q-19 29 0 50Q-23 54 -35 40ZM35 40Q19 29 0 50Q23 54 35 40Z"
            fill="#769661"
          />
        </g>
      )}
      {glyph === 2 && (
        <g>
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              transform={`rotate(${30 * i})`}
              d="M-7 -23L0 -53L7 -23Z"
              fill={i % 2 ? ink : accent}
            />
          ))}
          <circle r="29" />
          <circle r="23" fill={accent} />
        </g>
      )}
      {glyph === 3 && (
        <g>
          <path d="M0 -6C-23 -66 -66 -39 -40 -5C-61 22 -19 53 0 15C19 53 61 22 40 -5C66 -39 23 -66 0 -6Z" />
          {[-1, 1].map((side) => (
            <g key={side} transform={`scale(${side} 1)`}>
              <path
                d="M5 -2Q37 -56 40 -24Q38 -5 5 -2ZM6 6Q48 -4 31 19Q17 30 6 6Z"
                fill={accent}
              />
              <path fill="none" d="M0 -8Q0 -36 13 -42" />
              <circle cx="13" cy="-42" r="3" />
            </g>
          ))}
        </g>
      )}
      {glyph === 4 && (
        <g>
          <path d="M0 51C-48 23 -58 -10 0 -51C58 -10 48 23 0 51Z" />
          <path d="M0 43C-32 10 -27 -3 0 -42C27 -3 32 10 0 43Z" fill={accent} />
          <path d="M-49 0Q0 -33 49 0Q0 33 -49 0Z" fill={ink} />
        </g>
      )}
      {glyph === 5 && (
        <g>
          <path d="M43 -27A48 48 0 1 0 43 27C-17 32 -17 -32 43 -27Z" />
          <path
            d="M28 -36Q-35 -34 -35 0T28 36"
            fill="none"
            stroke={accent}
            strokeWidth="6"
          />
          <circle cx="38" cy="-4" r="8" fill={accent} />
        </g>
      )}
      <g
        transform={
          glyph === 0
            ? "translate(0 -8)"
            : glyph === 5
              ? "translate(-10 0)"
              : "translate(0 3)"
        }
      >
        <g className="eye" style={{ animationDelay: -index * 0.87 + "s" }}>
          <path d="M-26 0Q0 -36 26 0Q0 36 -26 0Z" fill={cream} stroke={coal} />
          <g className="pupil">
            <circle r="13" fill={accent} stroke="none" />
            <circle r="9" fill={coal} stroke="none" />
            <circle cx="3" cy="-4" r="3" fill={cream} stroke="none" />
          </g>
        </g>
      </g>
    </svg>
  );
}

export function ShowTitle() {
  return (
    <>
      <h1 className="show-title">
        <Wordmark />
      </h1>
      <div className="ensemble" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <Emblem key={i} index={i} />
        ))}
      </div>
    </>
  );
}

export function Landscape() {
  return (
    <svg
      className="landscape"
      aria-hidden
      viewBox="0 0 1440 810"
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="1440" height="810" fill="#da8d59" />
      <circle cx="1020" cy="358" r="276" fill="#eaa363" />
      <circle cx="1020" cy="358" r="219" fill="#f0bb74" />
      <circle cx="1020" cy="358" r="165" fill="#ffe6a7" />
      <path
        fill="#b35036"
        d="M0 263Q170 258 230 346T560 382Q720 380 840 433T1270 344L1440 290V810H0"
      />
      <path
        fill="#79332c"
        d="M0 365Q232 490 540 448T920 492L1220 398 1440 397V810H0"
      />
      <path fill="#43252a" d="M0 500Q290 440 535 530T1190 484L1440 446V810H0" />
      <path
        fill="#21171c"
        d="M0 520Q160 619 440 575T951 605Q1294 657 1440 511V810H0"
      />
      <path fill="#0e1217" d="M0 740Q300 651 720 699T1440 621V810H0" />
    </svg>
  );
}

export function FinalePrint() {
  return (
    <svg aria-hidden className="finale-print" viewBox="0 0 600 800" fill="none">
      {["#f8c4b6", "#ed8093", "#f6b049", "#ed713c", "#cb3921"].map(
        (stroke, i) => (
          <path
            key={stroke}
            stroke={stroke}
            strokeWidth="44"
            strokeLinecap="round"
            d={`M${490 - i * 53} 870 C${465 - i * 55} 545 ${20 + i * 40} 650 ${20 + i * 40} 345 Q${20 + i * 40} ${85 + i * 37} -150 ${90 + i * 37}`}
          />
        ),
      )}
      <g transform="translate(126 510)">
        {Array.from({ length: 9 }, (_, i) => (
          <path
            key={i}
            transform={`rotate(${i * 40})`}
            fill={i % 2 ? "#ec7181" : "#ef4826"}
            d="M0 0 Q-104 -165 0 -175 Q104 -165 0 0"
          />
        ))}
        <circle r="90" fill="#ffac49" />
        <circle r="51" fill="#fbe9c5" />
      </g>
    </svg>
  );
}
