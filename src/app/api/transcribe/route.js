import { NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

export async function POST(req) {
  try {
    const contentType = req.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        { error: "Expected multipart/form-data" },
        { status: 400 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("audio");
    if (!file) {
      return NextResponse.json(
        { error: "Missing 'audio' file" },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const base64 = buffer.toString("base64");

    const model = genAI.getGenerativeModel({ model: "gemini-2.0-flash" });

    const prompt =
      "Transcribe the following audio to plain text. Return only the transcript without any extra words.";

    const result = await model.generateContent([
      { inlineData: { data: base64, mimeType: file.type || "audio/webm" } },
      { text: prompt },
    ]);

    const response = await result.response;
    const text = (response.text() || "").trim();

    if (!text) {
      return NextResponse.json({ error: "Empty transcript" }, { status: 500 });
    }

    return NextResponse.json({ transcript: text });
  } catch (error) {
    console.error("/api/transcribe error:", error);
    return NextResponse.json(
      { error: error.message || "Transcription failed" },
      { status: 500 }
    );
  }
}
