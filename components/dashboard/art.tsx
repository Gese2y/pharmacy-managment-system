export function Skyline() {
  return (
    <svg
      className="skyline"
      aria-hidden
      viewBox="0 0 236 145"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.05"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <circle cx="63" cy="42" r="23" fill="#ffdc42" stroke="none" />
      <path
        d="M0 66Q16 55 27 59L42 54L60 59L80 47L103 53L142 41L157 49L182 46L208 55L236 46V145H0Z"
        fill="#c0d9ff"
        stroke="none"
      />
      <path
        d="M0 70L29 65L47 71L86 58L100 61L114 55L177 62L208 52L236 61V145H0"
        fill="#98c2fc"
        stroke="none"
      />
      <path d="M3 38H40M8 34H17Q20 28 28 34H33M77 22H100M88 18H91Q99 11 105 18H113M181 25Q186 24 188 28Q190 25 195 25M202 19Q205 17 208 21Q211 17 215 19" />
      <g fill="#e2efff">
        <path d="M0 88H8V65H24V87H39V76H57V86H66V53H85V83H104V63H118V100H0Z" />
        <path d="M117 102V31L125 23V15L141 6L150 15V23L158 31V95M126 23L141 15L150 23M117 31L141 20L158 31M141 20V91" />
        <path d="M166 94V62H190V78H201V46H220V76H236V95M202 46L213 40L220 46M210 46V93" />
        <path d="M31 107V69H34V64L46 59L60 64V69H63V107M32 69H63M78 102V82H83V75H99V82H103V102M79 82H102" />
      </g>
      {Array.from({ length: 14 }, (_, i) => (
        <path key={i} d={"M118 " + (35 + i * 4.5) + "l23 -10 16 10"} />
      ))}
      {Array.from({ length: 8 }, (_, i) => (
        <path
          key={i}
          d={
            "M68 " +
            (56 + i * 4) +
            "h15M204 " +
            (51 + i * 4) +
            "h13M168 " +
            (65 + i * 4) +
            "h20M36 " +
            (72 + i * 3) +
            "h21"
          }
        />
      ))}
      <path d="M11 68H21M11 73H21M11 78H21M46 59V51M39 64H55M152 28V90M122 30V92M130 26V88M137 23V91M58 70V95" />
      <g fill="#bedafe">
        {[2, 19, 61, 72, 109, 161, 170, 222, 235].map((x, i) => (
          <path
            key={x}
            transform={"translate(" + x + " " + (89 + (i % 3) * 4) + ")"}
            d="M0 11V0 M-1 3Q-15 5 -9 -7Q-9 -16 -2 -15Q5 -22 8 -10Q16 -8 11 -1Q8 4 -1 3Z"
          />
        ))}
      </g>
      <path d="M0 101L236 88V145H0Z" fill="#a8ceff" />
      <path
        d="M0 110L236 97V102L0 115ZM18 114V140H23V114M85 111V136H91V111M157 107V129H164V106M218 102V120H225V102"
        fill="#e9f3ff"
      />
      <g transform="rotate(-3.15 0 105)">
        <path d="M35 108V94H174Q183 94 191 103Q194 108 188 108Z" fill="white" />
        <path
          d="M35 104H190M65 94V108M111 94V108M158 94V108M163 97H179L184 101H163Z"
          fill="currentColor"
        />
        {Array.from({ length: 13 }, (_, i) => (
          <rect
            key={i}
            x={39 + i * 9.2}
            y="97"
            width="5"
            height="4"
            rx=".5"
            fill="currentColor"
          />
        ))}
        <path d="M0 87H236M124 94L115 87H126" />
      </g>
      <path
        d="M-2 119Q34 124 45 130T107 128Q169 118 241 119V146H-2Z"
        fill="#d1e6ff"
      />
      <path d="M0 137Q96 152 154 132Q203 121 236 130M186 140L236 135" />
    </svg>
  );
}
export function Pack({ id }: { id: number }) {
  const fill = ["#2455d8", "#08a789", "#f18d1d", "#e55763", "#804bdf"][id % 5];
  return (
    <svg aria-hidden className="pack" viewBox="0 0 42 42">
      {id % 3 === 1 ? (
        <g transform="rotate(-10 21 21)">
          <rect x="13" y="4" width="16" height="8" rx="2" fill={fill} />
          <rect
            x="10"
            y="11"
            width="22"
            height="26"
            rx="6"
            fill="white"
            stroke="#c1cce0"
          />
          <path d="M10 18H32V31H10Z" fill={fill} />
          <path d="M17 24H25M21 20V28" stroke="#fff" strokeWidth="2.5" />
          <path
            d="M29 14V34"
            stroke="#152649"
            strokeOpacity=".12"
            strokeWidth="3"
          />
        </g>
      ) : (
        <g transform="rotate(-13 21 21)">
          <path d="M4 13L12 8H38V29L31 34H4Z" fill="#fff" stroke="#c3cde1" />
          <path d="M4 14H31V22H4Z" fill={fill} />
          <path d="M31 13L38 8V29L31 34Z" fill={fill} opacity=".42" />
          <path d="M7 18h13" stroke="white" strokeWidth="2.2" />
          <path d="M7 26H25M7 29H19" stroke={fill} strokeWidth="1.3" />
          <path d="M4 13L12 8H38L31 13Z" fill="#e5ebf6" />
        </g>
      )}
    </svg>
  );
}
