import { ImageResponse } from "next/og";
import { site } from "@/content/site";

export const alt = site.title;
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#F0F0EF",
          padding: "56px 68px",
          fontFamily: "system-ui, sans-serif",
          position: "relative",
          color: "#1D2425",
        }}
      >
        {/* Ambient horizon accent bar along the bottom */}
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: "148px",
            background:
              "linear-gradient(180deg, rgba(240,240,239,0) 0%, #22292A 100%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: "84px",
            background:
              "linear-gradient(90deg, rgba(104,168,160,0.28) 0%, rgba(229,183,213,0.34) 48%, rgba(143,164,220,0.30) 100%)",
          }}
        />

        {/* Top bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            position: "relative",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              border: "1px solid rgba(29,36,37,0.14)",
              padding: "8px 18px",
              borderRadius: "4px",
              fontSize: "16px",
              fontWeight: 600,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              fontFamily: "Georgia, serif",
            }}
          >
            {site.name}
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "14px",
              color: "#555E60",
              letterSpacing: "0.06em",
              textTransform: "uppercase",
            }}
          >
            <div
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "9999px",
                backgroundColor: "#68A8A0",
              }}
            />
            Built on NEAR Protocol
          </div>
        </div>

        {/* Center headline + dark slate command card */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            position: "relative",
            marginTop: "-8px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              fontFamily: "Georgia, serif",
              fontSize: "64px",
              lineHeight: 1.06,
              letterSpacing: "-0.025em",
              color: "#1D2425",
            }}
          >
            <span>{site.hero.headlineSans}</span>
            <span>{site.hero.headlineSerif}</span>
          </div>

          <div
            style={{
              marginTop: "20px",
              fontSize: "21px",
              lineHeight: 1.45,
              color: "#4E5657",
              maxWidth: "740px",
            }}
          >
            {site.hero.subtitle}
          </div>

          <div
            style={{
              marginTop: "36px",
              width: "620px",
              backgroundColor: "#22292A",
              color: "#E4E9E9",
              borderRadius: "14px",
              padding: "22px 26px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              border: "1px solid rgba(255,255,255,0.08)",
              boxShadow: "0 24px 60px -16px rgba(18,26,27,0.45)",
              fontSize: "17px",
            }}
          >
            <span>Allow my agent to pay up to 5 NEAR a week</span>
            <div
              style={{
                width: "34px",
                height: "34px",
                borderRadius: "7px",
                backgroundColor: "#FFFFFF",
                color: "#1D2425",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 700,
                fontSize: "18px",
              }}
            >
              ↑
            </div>
          </div>
        </div>

        <div style={{ height: "12px" }} />
      </div>
    ),
    {
      ...size,
    }
  );
}
