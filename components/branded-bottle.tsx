import { useId } from "react";

// The default photographed bottle has Gelead printed on it. Other pharmacies
// get a label drawn from their own brand settings until they upload a photo.
export function BrandedBottle({
  name,
  logo,
  label,
}: {
  name: string;
  logo: string;
  label: string;
}) {
  const id = useId().replaceAll(":", "");
  const paint = (key: string) => "url(#" + id + key + ")";
  return (
    <svg
      className="customBottle"
      role="img"
      aria-label={label}
      viewBox="0 0 490 670"
    >
      <defs>
        <linearGradient id={id + "glass"}>
          <stop stopColor="#b0bdcf" />
          <stop offset=".08" stopColor="#f6f9ff" />
          <stop offset=".28" stopColor="white" />
          <stop offset=".55" stopColor="#eff3fa" />
          <stop offset=".92" stopColor="#a6b2c3" />
          <stop offset="1" stopColor="#dbe1e8" />
        </linearGradient>
        <linearGradient id={id + "gloss"}>
          <stop stopColor="#030b30" stopOpacity=".28" />
          <stop offset=".21" stopColor="white" stopOpacity=".20" />
          <stop offset=".4" stopColor="white" stopOpacity="0" />
          <stop offset=".87" stopColor="#030b30" stopOpacity=".37" />
          <stop offset="1" stopColor="#fff" stopOpacity=".11" />
        </linearGradient>
        <pattern
          id={id + "ribs"}
          patternUnits="userSpaceOnUse"
          width="8"
          height="90"
        >
          <path d="M2 0V90" stroke="white" strokeWidth="3" opacity=".66" />
          <path d="M5 0V90" stroke="#637691" strokeWidth="2" opacity=".22" />
        </pattern>
        <radialGradient id={id + "shadow"}>
          <stop stopColor="currentColor" stopOpacity=".34" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="220" cy="599" rx="217" ry="37" fill={paint("shadow")} />
      <g transform="rotate(13 245 310)">
        <path
          fill={paint("glass")}
          d="M116 110H374V157Q374 170 392 177Q425 188 425 230V515Q425 568 383 574Q245 596 107 574Q65 568 65 515V230Q65 188 98 177Q116 170 116 157Z"
        />
        <path
          d="M116 125Q245 147 374 125V153Q245 174 116 153Z"
          fill="#374263"
          opacity=".21"
        />
        <path
          d="M101 55Q101 42 118 40Q245 23 372 40Q389 42 389 55V130Q389 142 377 144Q245 163 113 144Q101 142 101 130Z"
          fill={paint("glass")}
        />
        <path
          d="M102 54Q245 72 388 54V125Q245 147 102 125Z"
          fill={paint("ribs")}
        />
        <ellipse cx="245" cy="49" rx="141" ry="13" fill="white" opacity=".86" />
        <path
          d="M65 231Q245 259 425 231V509Q245 541 65 509Z"
          fill="currentColor"
        />
        <text
          x="245"
          y="339"
          textAnchor="middle"
          fontSize={Math.min(82, 485 / Math.max(name.length, 1))}
          fontWeight="720"
          letterSpacing="-2"
          fill="#fff"
        >
          {name}
        </text>
        <path
          d="M97 366Q245 383 393 366"
          stroke="#fff"
          strokeWidth="2"
          opacity=".7"
        />
        {logo ? (
          <image href={logo} x="201" y="402" width="88" height="88" />
        ) : (
          <path
            fill="white"
            d="M227 402H263V432H293V468H263V498H227V468H197V432H227Z"
          />
        )}
        <path
          d="M65 231Q245 259 425 231V509Q245 541 65 509Z"
          fill={paint("gloss")}
        />
        <path
          d="M81 542Q245 582 409 542"
          stroke="#fff"
          opacity=".6"
          strokeWidth="6"
          fill="none"
        />
      </g>
    </svg>
  );
}
