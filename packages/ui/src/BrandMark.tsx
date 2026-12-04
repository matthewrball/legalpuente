/**
 * The LegalPuente mark (a hand holding a page), the same drawing as the app icon in public/favicon.svg.
 * `tile` draws the navy rounded square of the icon; leave it off on navy surfaces (top bar, staff sidebar),
 * where the mark sits on the navy itself. Decorative: the wordmark beside it carries the name.
 */
export function BrandMark({ tile = false, className }: { tile?: boolean; className?: string }) {
  return (
    <svg
      className={className ? `brand-mark ${className}` : 'brand-mark'}
      viewBox={tile ? '0 0 512 512' : '41 64 422 422'}
      aria-hidden="true"
      focusable="false"
    >
      {tile ? <rect width="512" height="512" rx="96" fill="#1C2A5A" /> : null}
      <path fill="#8F98CF" d="M179 79H340L408 147V380H165V93a14 14 0 0 1 14-14z" />
      <g transform="scale(0.345013) translate(0 -24.0) translate(0.000000,1532.000000) scale(0.100000,-0.100000)">
        <path
          fill="#FFFFFF"
          stroke="#1C2A5A"
          strokeWidth="406"
          strokeLinejoin="round"
          paintOrder="stroke"
          d="M4350 5843 c-504 -51 -766 -121 -1111 -294 -437 -218 -726 -450 -1325 -1065 -445 -457 -499 -519 -560 -649 -203 -436 -66 -1291 304 -1889 217 -350 392 -486 627 -486 112 0 176 21 438 146 582 278 785 342 1227 389 329 35 648 -5 1480 -185 668 -145 1343 -264 1880 -332 280 -35 1043 -35 1225 0 615 119 907 251 1675 758 258 170 1033 725 1297 929 971 750 1640 1326 1745 1500 256 425 -85 852 -627 785 -283 -35 -410 -94 -995 -460 -135 -84 -326 -202 -425 -263 -99 -61 -263 -163 -365 -227 -102 -64 -300 -184 -440 -265 -140 -81 -325 -189 -410 -238 -524 -307 -1005 -537 -1258 -603 -375 -97 -756 -98 -1437 -4 -196 28 -348 48 -640 85 -66 8 -215 24 -330 35 -233 22 -294 36 -336 76 -52 50 -29 116 51 148 116 46 167 49 1235 56 972 7 1014 8 1123 28 254 48 428 136 544 275 241 290 180 702 -137 912 -203 136 -379 177 -935 220 -612 47 -1082 126 -1655 275 -796 208 -1008 257 -1330 304 -262 39 -425 50 -535 39z"
        />
      </g>
    </svg>
  );
}
