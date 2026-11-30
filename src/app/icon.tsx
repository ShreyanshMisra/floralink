import { ImageResponse } from "next/og";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

// A leaf glyph on FloraLink's forest green.
export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#164e37",
          borderRadius: 14,
        }}
      >
        <svg width="44" height="44" viewBox="0 0 24 24" fill="none">
          <path
            d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14Z"
            fill="#9fdcb6"
            stroke="#f7faf5"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path d="M5 19 14 10" stroke="#164e37" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </div>
    ),
    size,
  );
}
