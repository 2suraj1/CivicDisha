
import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";

export async function POST() {
    try {
        const apiKey = process.env.GEMINI_API_KEY;

        if (!apiKey) {
            return NextResponse.json(
                { error: "Gemini API key is missing." },
                { status: 500 }
            );
        }

        // Initialize the Gemini client for Live API token creation.
        const ai = new GoogleGenAI({
            apiKey,
            httpOptions: {
                apiVersion: "v1alpha",
            },
        });

        const now = Date.now();

        // Generate a short-lived token for one Live session.
        const token = await ai.authTokens.create({
            config: {
                uses: 1,

                expireTime: new Date(
                    now + 30 * 60 * 1000
                ).toISOString(),

                newSessionExpireTime: new Date(
                    now + 60 * 1000
                ).toISOString(),

                httpOptions: {
                    apiVersion: "v1alpha",
                },
            },
        });

        if (!token.name) {
            throw new Error("Token generation failed.");
        }

        return NextResponse.json({
            token: token.name,
        });
    } catch (error) {
        console.error("Gemini Live token error:", error);

        return NextResponse.json(
            { error: "Unable to create Gemini Live session token." },
            { status: 500 }
        );
    }
}
