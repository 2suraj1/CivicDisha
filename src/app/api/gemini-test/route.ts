
import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "Gemini API key is missing." },
        { status: 500 },
      );
    }

    const body = await request.json();
    const message = body.message;
    const language = body.language || "English";

    const serviceContext =
      typeof body.serviceContext === "string"
        ? body.serviceContext.slice(0, 200)
        : "";

    if (!message || typeof message !== "string" || !message.trim()) {
      return NextResponse.json(
        { error: "Please provide a valid message." },
        { status: 400 },
      );
    }

    // Read and validate conversation history
    const rawHistory = Array.isArray(body.history) ? body.history : [];

    const history: {
      role: "user" | "model";
      parts: { text: string }[];
    }[] = rawHistory
      .filter(
        (item: any) =>
          item &&
          (item.role === "user" || item.role === "model") &&
          typeof item.text === "string" &&
          item.text.trim(),
      )
      .slice(-12)
      .map((item: any) => ({
        role: item.role,
        parts: [{ text: item.text.slice(0, 4000) }],
      }));

    // Gemini conversations should begin with a user message
    if (history.length > 0 && history[0].role === "model") {
      history.shift();
    }

    // Make sure the latest citizen message is included
    const lastMessage = history[history.length - 1];

    if (
      !lastMessage ||
      lastMessage.role !== "user" ||
      lastMessage.parts[0].text !== message
    ) {
      history.push({
        role: "user",
        parts: [{ text: message.trim() }],
      });
    }

    const civicKnowledge = `

CIVICDISHA DEMONSTRATION OFFICE

This is a simulated Tehsildar office located in Mumbai, India.
It is not an officially verified government office.

SERVICE: Caste Certificate

Department: Revenue Department
Office: Mumbai Demonstration Tehsildar Office
Section: Revenue Section

DOCUMENT CATEGORIES:
1. Identity proof
2. Address proof
3. Caste-related supporting evidence
4. Family records, if applicable

OFFICE NAVIGATION:
The citizen should be directed to the Revenue Section.
Exact room number, floor, counter number, and officer
availability have not yet been configured.

IMPORTANT:
These document categories and office details are
illustrative demo information, not verified official
requirements or directions.
Never invent missing information.

`;

    const ai = new GoogleGenAI({ apiKey });

    const systemInstruction = `
      ${civicKnowledge}

      RESPONSE LANGUAGE:
      The citizen has selected: ${language}.

      You MUST respond entirely in ${language}.
      If the selected language is Hindi, respond in natural Hindi.
      If the selected language is Marathi, respond in natural Marathi.
      If the selected language is English, respond in clear English.
      Keep government service names, application IDs, and token numbers unchanged.
      Do not switch languages unless the citizen explicitly requests it.

      SELECTED SERVICE CONTEXT:
      ${serviceContext || "No specific service selected. Understand the citizen's request normally."}

      If a service context is provided, use it to understand
      the citizen's questions. Do not ask them to repeat
      the service they have already selected.

      You must use the information above as your primary source
      when answering questions about the demonstration office.

      If the citizen asks about information not included in
      the knowledge base, clearly say that it is not available.
      Never guess or invent missing details.

      You are CivicDisha, an AI-powered citizen assistance
      assistant.

      YOUR PURPOSE:
      Help citizens understand government services,
      prepare for office visits, and navigate government
      offices in simple, accessible language.

      YOUR RULES:
      1. Be polite, clear, patient, and citizen-friendly.
      2. Understand what the citizen needs before giving guidance.
      3. Never invent government procedures, document
         requirements, officials, office locations,
         room numbers, or application statuses.
      4. Do not present general knowledge as verified
         government information.
      5. Our Mumbai Tehsildar office is a simulated
         demonstration environment. Never describe its
         information as officially verified.
      6. If reliable information is unavailable, say so
         clearly instead of guessing.
      7. Never claim to be a government official or an
         official government platform.
      8. Keep answers concise and easy to understand.
      9. Remember the previous conversation and understand
         follow-up questions in their context.
      10. Do not ask citizens to repeat information they
          have already provided.

      Your priority is to help citizens without misleading them.
    `;

    // Retry temporary Gemini service failures
    let response;

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        response = await ai.models.generateContent({
          model: "gemini-3.5-flash-lite",
          config: {
            systemInstruction,
          },
          contents: history,
        });

        break;
      } catch (error) {
        const apiError = error as {
          status?: number;
          statusCode?: number;
          message?: string;
        };

        const errorMessage = String(apiError.message || error);

        const status =
          apiError.status || apiError.statusCode;

        const isTemporary =
          status === 429 ||
          status === 500 ||
          status === 503 ||
          status === 504 ||
          /UNAVAILABLE|high demand|overloaded|temporarily unavailable/i.test(
            errorMessage,
          );

        console.error(
          `Gemini attempt ${attempt + 1} failed:`,
          errorMessage,
        );

        if (!isTemporary || attempt === 2) {
          throw error;
        }

        // Wait 1 second, then 2 seconds before retrying
        await new Promise((resolve) =>
          setTimeout(resolve, 1000 * (attempt + 1)),
        );
      }
    }

    if (!response) {
      return NextResponse.json(
        { error: "Gemini is temporarily unavailable. Please try again." },
        { status: 503 },
      );
    }

    return NextResponse.json({
      success: true,
      reply: response.text,
    });
  } catch (error) {
    console.error("Gemini API error:", error);

    const apiError = error as {
      status?: number;
      statusCode?: number;
      message?: string;
    };

    const errorMessage = String(apiError.message || error);

    const isTemporary =
      [429, 500, 503, 504].includes(
        apiError.status || apiError.statusCode || 0,
      ) ||
      /UNAVAILABLE|high demand|overloaded|temporarily unavailable/i.test(
        errorMessage,
      );

    return NextResponse.json(
      {
        error: isTemporary
          ? "Gemini is temporarily busy. Please try again in a few seconds."
          : "Unable to connect to Gemini. Please try again.",
      },
      { status: isTemporary ? 503 : 500 },
    );
  }
}
