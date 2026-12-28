import { Font } from "@react-pdf/renderer";
import regular from "@fontsource/inter/files/inter-latin-400-normal.woff?url";
import bold from "@fontsource/inter/files/inter-latin-700-normal.woff?url";
import logo from "~/resources/logo.ico?url";

export { regular, bold };
Font.register({ family: "Inter", fonts: [
    { src: regular, fontWeight: 400 },
    { src: bold, fontWeight: 700 },
] });

// Le navigateur décode le logo ICO et les illustrations SVG pour le moteur PDF.
export async function toPng(src: string, scale = 1) {
    const image = new window.Image();
    image.src = src;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth * scale;
    canvas.height = image.naturalHeight * scale;
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
}

export const logoPng = () => toPng(logo);
