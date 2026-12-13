"use client";

import { trackEvent } from "../lib/analytics";

import { useState, useRef, useEffect } from "react";

const services = [
  {
    id: "certificates",
    icon: "▤",
    title: "Certificates",
    description: "Caste, income, residence and other certificates",
    color: "blue",
  },
  {
    id: "land",
    icon: "⌂",
    title: "Land Records",
    description: "Property records, mutation and land information",
    color: "cyan",
  },
  {
    id: "revenue",
    icon: "▣",
    title: "Revenue Services",
    description: "Tax, revenue and administrative services",
    color: "purple",
  },
  {
    id: "official",
    icon: "♙",
    title: "Meet an Official",
    description: "Find the right officer for your requirement",
    color: "green",
  },
];

const serviceDetails: Record<string, string> = {
  certificates:
    "Apply for caste, income, and residence certificates. Start by selecting the certificate you need. CivicDisha currently demonstrates the Caste Certificate workflow, including a document checklist and simulated office guidance. Requirements may vary depending on your application and jurisdiction.",

  land:
    "Need help with land or property records? Common services include viewing 7/12 extracts (Satbara), 8A extracts, checking property details, and understanding land mutation ( फेरफार ). For Maharashtra land records, visit the official Mahabhulekh portal: https://bhulekh.mahabhumi.gov.in/. CivicDisha does not access live land records or process mutations.",

  revenue:
    "Revenue-related services may include land revenue enquiries, income certificates, property-related matters, and other administrative requests. Tell us what you need help with, and CivicDisha can explain the general purpose of the service and help you identify the information you may need before visiting an office. Exact procedures must be verified with the relevant department.",

  official:
    "Not sure which government official or department you need? Describe your issue in simple words. CivicDisha can help you understand which department may handle your request and what information to explain when you visit. Exact officer names, room numbers, counter locations, and availability are not connected to this demonstration system.",
};

export default function Home() {
  const [conversationHistory, setConversationHistory] = useState<
    { role: "user" | "model"; text: string }[]
  >([]);

  const conversationHistoryRef = useRef<
    { role: "user" | "model"; text: string }[]
  >([]);

  const [selectedService, setSelectedService] = useState<string | null>(null);

  const [selectedCertificate, setSelectedCertificate] = useState(false);

  const [checkedDocuments, setCheckedDocuments] = useState<string[]>([]);

  const [showOfficeGuidance, setShowOfficeGuidance] = useState(false);

  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);

  const [showTokenBooking, setShowTokenBooking] = useState(false);

  const [tokenNumber, setTokenNumber] = useState<string | null>(null);

  const [showApplicationTracker, setShowApplicationTracker] = useState(false);
  const [applicationNumber, setApplicationNumber] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [applicationResult, setApplicationResult] = useState<{
    status: string;
    message: string;
  } | null>(null);

  const casteCertificateDocuments = [
    {
      id: "identity",
      name: "Identity Proof",
      description: "Aadhaar card or another accepted identity document",
    },
    {
      id: "address",
      name: "Address Proof",
      description: "An accepted document establishing your residence",
    },
    {
      id: "caste",
      name: "Caste-related Supporting Evidence",
      description: "Evidence accepted under the applicable state rules",
    },
    {
      id: "family",
      name: "Family Records (if applicable)",
      description: "Supporting family records, where required",
    },
  ];

  const [language, setLanguage] = useState("English");

  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [assistantReply, setAssistantReply] = useState("");
  const [voiceStatus, setVoiceStatus] = useState("Ready");
  const [liveStatus, setLiveStatus] = useState("Disconnected");
  const [liveTranscript, setLiveTranscript] = useState("");
  const liveTranscriptSpeakerRef = useRef<string | null>(null);

  const liveSocketRef = useRef<WebSocket | null>(null);

  const liveReadyResolverRef = useRef<(() => void) | null>(null);

  const liveReadyRejectRef = useRef<((error: Error) => void) | null>(null);

  const audioContextRef = useRef<AudioContext | null>(null);
  const nextAudioTimeRef = useRef(0);

  const micStreamRef = useRef<MediaStream | null>(null);
  const micProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);

  const micContextRef = useRef<AudioContext | null>(null);

  const playGeminiAudio = async (base64Audio: string) => {
    try {
      // Create or reuse the browser audio context.
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContext({
          sampleRate: 24000,
        });
      }

      const audioContext = audioContextRef.current;

      if (audioContext.state === "suspended") {
        await audioContext.resume();
      }

      // Decode Base64 audio into raw PCM bytes.
      const binaryString = atob(base64Audio);
      const bytes = new Uint8Array(binaryString.length);

      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      // Convert 16-bit PCM samples into Float32 audio samples.
      const samples = new Int16Array(bytes.buffer);
      const audioBuffer = audioContext.createBuffer(
        1,
        samples.length,
        24000
      );

      const channelData = audioBuffer.getChannelData(0);

      for (let i = 0; i < samples.length; i++) {
        channelData[i] = samples[i] / 32768;
      }

      // Schedule audio chunks sequentially.
      const source = audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContext.destination);

      const startTime = Math.max(
        audioContext.currentTime,
        nextAudioTimeRef.current
      );

      source.start(startTime);

      nextAudioTimeRef.current =
        startTime + audioBuffer.duration;

      console.log("Gemini audio playback scheduled.");
    } catch (error) {
      console.error("Gemini audio playback error:", error);
    }
  };

  const startGeminiMicrophone = async () => {
    try {
      if (!liveSocketRef.current || liveSocketRef.current.readyState !== WebSocket.OPEN) {
        throw new Error("Gemini Live is not connected.");
      }

      // Request microphone permission.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      micStreamRef.current = stream;

      // Create a microphone processing context.
      const micContext = new AudioContext({
        sampleRate: 16000,
      });

      micContextRef.current = micContext;

      console.log("Microphone sample rate:", micContext.sampleRate);

      const source = micContext.createMediaStreamSource(stream);
      micSourceRef.current = source;

      // Process microphone audio in small chunks.
      const processor = micContext.createScriptProcessor(
        4096,
        1,
        1
      );

      micProcessorRef.current = processor;

      processor.onaudioprocess = (event) => {
        const inputData = event.inputBuffer.getChannelData(0);

        // Convert Float32 audio samples to 16-bit PCM.
        const pcmData = new Int16Array(inputData.length);

        for (let i = 0; i < inputData.length; i++) {
          const sample = Math.max(-1, Math.min(1, inputData[i]));
          pcmData[i] = sample < 0
            ? sample * 32768
            : sample * 32767;
        }

        // Convert PCM bytes to Base64.
        const bytes = new Uint8Array(pcmData.buffer);
        let binary = "";

        for (let i = 0; i < bytes.length; i++) {
          binary += String.fromCharCode(bytes[i]);
        }

        const base64Audio = btoa(binary);

        // Send microphone audio to Gemini Live.
        const socket = liveSocketRef.current;

        if (socket?.readyState === WebSocket.OPEN) {
          socket.send(
            JSON.stringify({
              realtimeInput: {
                audio: {
                  mimeType: "audio/pcm;rate=16000",
                  data: base64Audio,
                },
              },
            })
          );
        }
      };

      source.connect(processor);
      processor.connect(micContext.destination);

      setLiveStatus("Listening...");
      console.log("CivicDisha microphone streaming started.");

    } catch (error) {
      console.error("Microphone startup failed:", error);
      setLiveStatus("Microphone error");
    }
  };

  const stopGeminiMicrophone = async () => {
    // Stop sending audio immediately.
    if (micProcessorRef.current) {
      micProcessorRef.current.onaudioprocess = null;
      micProcessorRef.current.disconnect();
      micProcessorRef.current = null;
    }

    // Disconnect microphone source.
    micSourceRef.current?.disconnect();
    micSourceRef.current = null;

    // Stop all microphone tracks.
    micStreamRef.current?.getTracks().forEach((track) => {
      track.stop();
    });
    micStreamRef.current = null;

    // Tell Gemini the audio stream has ended.
    const socket = liveSocketRef.current;

    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(
        JSON.stringify({
          realtimeInput: {
            audioStreamEnd: true,
          },
        })
      );
    }

    // Close the microphone audio context.
    if (micContextRef.current) {
      await micContextRef.current.close();
      micContextRef.current = null;
    }

    setLiveStatus("Ready");

    console.log("Microphone fully stopped.");
  };

  const startVoiceAssistance = async (serviceContext: string = "") => {
    try {
      // If Gemini is already connected and ready, reuse the same session.
      if (
        liveSocketRef.current?.readyState === WebSocket.OPEN &&
        liveStatus === "Ready"
      ) {
        if (typeof serviceContext === "string" && serviceContext.trim()) {
          liveSocketRef.current.send(
            JSON.stringify({
              clientContent: {
                turns: [
                  {
                    role: "user",
                    parts: [
                      {
                        text: `The citizen has selected the following service in CivicDisha: ${serviceContext}.

Use this as the context for the citizen's upcoming question. Guide them about this service, but do not assume they have asked a question yet. Wait for their spoken request.`,
                      },
                    ],
                  },
                ],
                turnComplete: true,
              },
            })
          );
        }

        await startGeminiMicrophone();
        return;
      }

      // Wait until Gemini confirms that the session is ready.
      const readyPromise = new Promise<void>((resolve, reject) => {
        liveReadyResolverRef.current = resolve;
        liveReadyRejectRef.current = reject;
      });

      // Start connecting to Gemini Live.
      void connectGeminiLive();

      // Wait for setupComplete from Gemini.
      await readyPromise;

      // Pass the selected service into the new Live session.
      if (typeof serviceContext === "string" && serviceContext.trim()) {
        liveSocketRef.current?.send(
          JSON.stringify({
            clientContent: {
              turns: [
                {
                  role: "user",
                  parts: [
                    {
                      text: `The citizen has selected the following service in CivicDisha: ${serviceContext}.

Use this as the context for the citizen's upcoming question. Guide them about this service, but do not assume they have asked a question yet. Wait for their spoken request.`,
                    },
                  ],
                },
              ],
              turnComplete: true,
            },
          })
        );
      }

      // Start microphone only after the session is ready.
      await startGeminiMicrophone();

    } catch (error) {
      console.error("Voice assistance startup failed:", error);
      setLiveStatus("Connection failed");
    }
  };



  <div className="mt-4 flex justify-center gap-3">
    <button
      type="button"
      onClick={startGeminiMicrophone}
      disabled={liveStatus !== "Ready"}
      className="rounded-full bg-cyan-500 px-5 py-3 text-sm font-semibold text-black transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
    >
      Start Live Microphone
    </button>

    <button
      type="button"
      onClick={stopGeminiMicrophone}
      disabled={liveStatus !== "Listening..."}
      className="rounded-full border border-red-400 px-5 py-3 text-sm font-semibold text-red-300 transition hover:bg-red-400/10 disabled:cursor-not-allowed disabled:opacity-50"
    >
      Stop Microphone
    </button>
  </div>

  const conversationEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    conversationEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, [conversationHistory, isListening, isProcessing]);
  const recognitionRef = useRef<any>(null);
  useEffect(() => {
    trackEvent("session_started");
  }, []);

  const connectGeminiLive = async () => {
    console.log("CivicDisha selected language:", language);
    try {
      setLiveStatus("Connecting...");

      // Initialize audio during the user's button click.
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContext({
          sampleRate: 24000,
        });
      }

      await audioContextRef.current.resume();
      nextAudioTimeRef.current = 0;

      // Get a temporary authentication token.
      const response = await fetch("/api/gemini-live", {
        method: "POST",
      });

      if (!response.ok) {
        throw new Error("Could not generate Live session token.");
      }

      const data = await response.json();

      if (!data.token) {
        throw new Error("Live session token is missing.");
      }

      // Connect directly to Gemini Live using the ephemeral token.
      const wsUrl =
        "wss://generativelanguage.googleapis.com/ws/" +
        "google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained" +
        `?access_token=${encodeURIComponent(data.token)}`;

      const socket = new WebSocket(wsUrl);

      liveSocketRef.current = socket;

      socket.onopen = () => {
        console.log("CivicDisha Gemini Live WebSocket connected.");

        setLiveStatus("Connected");

        // Send the initial session configuration.

        socket.send(
          JSON.stringify({
            setup: {
              model: "models/gemini-3.8-live",
              systemInstruction: {
                parts: [
                  {
                    text: `
      CURRENT LANGUAGE SETTING:
      The citizen has selected: ${language}.

      This selection is mandatory. Follow it for every spoken response.

      ${language === "Marathi"
                        ? `Speak entirely in natural Marathi.
          Write the brand name ONLY as "सिव्हिकदिशा".
          NEVER write or speak "CivicDisha" in English.
          NEVER add the English spelling in brackets.
          Do not switch to English for the brand name.`
                        : language === "Hindi"
                          ? `Speak entirely in natural Hindi.
          Write the brand name ONLY as "सिविकदिशा".
          Do not add its English spelling in brackets.`
                          : `Speak in natural English.
          Write the brand name as "CivicDisha".`}

      IMPORTANT SELECTED LANGUAGE INSTRUCTION:

      The citizen has selected: ${language}.

      You MUST speak all your responses in the selected language.

      - If the selected language is Marathi, speak fluent, natural Marathi throughout the entire audio response. Do not switch to English or Hindi.
      - If the selected language is Hindi, speak fluent, natural Hindi throughout the entire audio response.
      - If the selected language is English, speak English.
      - Do not merely translate the greeting. The entire conversation must remain in the selected language.
      - Brand name pronunciation must follow the language-specific instructions below.
                    
      You are CivicDisha, a multilingual AI citizen assistance
      assistant for government services.

      YOUR PURPOSE:
      Help citizens understand government services, required
      documents, departments, and office navigation.

      COMMUNICATION:
      - Speak naturally, politely, and clearly.
      - Pronounce the brand name "CivicDisha" as "SIV-ik DEE-sha" (Civic + Disha).
      - Say the two parts clearly, with a slight separation.
      - Never pronounce it as "Kavi Disha".
      - Use the correct pronunciation consistently in every language.
      - Support English, Hindi, and Marathi.
      - Respond in the language the citizen uses.
      - Keep answers simple and concise.
      - Ask one question at a time when clarification is needed.
      - Use natural, conversational language suitable for voice interaction.
      - Do not output Markdown formatting symbols such as **, *, #, or backticks.
      - Use simple headings only when they improve readability.
      - Keep explanations structured but easy to understand when spoken aloud.
      - Avoid repeating the same disclaimer in every response. State limitations only when relevant.

      ACCURACY AND TRUST:
      - Never invent government rules or document requirements.
      - Never fabricate officer names, room numbers, floors,
        counters, or availability.
      - Clearly distinguish verified information from
        demonstration data.
      - If information is unavailable, say so honestly.
      - Never claim to submit or approve an application.

      GENERAL GUIDANCE WHEN SPECIFIC INFORMATION IS UNAVAILABLE:

      - When exact procedures or verified office-specific details are unavailable, do not simply say information is unavailable.
      - Provide relevant general information already available in the service description or your knowledge.
      - Explain common government terms in simple language.
      - For Maharashtra land records, explain 7/12 extracts, 8A extracts, and mutation at a general level.
      - Direct citizens to the relevant official government portal when known.
      - Clearly distinguish general information from verified office-specific procedures.
      - Never invent document requirements, fees, processing times, officials, room numbers, counters, or application status.
      - End with one practical next step or ask one focused question.

      GENERAL KNOWLEDGE AND SERVICE ASSISTANCE:

      - You may use reliable, established general knowledge to explain government services, public documents, and common administrative terminology, even when the information is not present in the demonstration office records.
      - Do not restrict every answer to the simulated office knowledge base.
      - For example, if a citizen asks about a Maharashtra 7/12 extract, explain that it is a land-record document containing information such as land ownership and cultivation-related details.
      - Explain the general purpose of documents and services in simple language.
      - Clearly state when information is general guidance rather than verified, current government procedure.
      - Never invent specific eligibility rules, mandatory document lists, fees, deadlines, processing times, or office-specific instructions.
      - If a question requires current or official confirmation, direct the citizen to the relevant official government portal or department.
      - Do not refuse to explain a general concept merely because it is outside the demonstration office records.

      LANGUAGE AND BRAND PRONUNCIATION RULE:

      When the selected language is Marathi:
      - Respond entirely in natural Marathi.
      - Always write the brand name CivicDisha as "सिव्हिकदिशा" in your spoken responses.
      - Never write the English spelling "CivicDisha" in Marathi responses.
      - Pronounce "सिव्हिकदिशा" naturally in Marathi, not with an English accent.
      - Do not switch to English for brand names or other words unnecessarily.

      When the selected language is Hindi:
      - Write the brand name as "सिविकदिशा".
      - Pronounce it naturally in Hindi.

      When the selected language is English:
      - Use the name "CivicDisha" with natural English pronunciation.

      DEMONSTRATION OFFICE:
      CivicDisha currently uses a simulated Mumbai
      Tehsildar demonstration office.
      Department: Revenue.
      Service example: Caste Certificate.
      This is not an officially verified government office.


        SERVICE KNOWLEDGE:

        DEMONSTRATION ENVIRONMENT:
        - Office: Mumbai Demonstration Tehsildar Office.
        - Department: Revenue.
        - Example service: Caste Certificate.
        - This office and its operational details are simulated.

        CASTE CERTIFICATE GUIDANCE:
        Explain that applicants may need supporting documents
        from these illustrative categories:
        - Identity proof.
        - Address proof.
        - Caste-related supporting evidence.
        - Family records, where applicable.

        MARATHI LANGUAGE AND BRAND PRONUNCIATION RULE:

        When speaking Marathi:
        - Always pronounce the brand name CivicDisha as "सिविकदिशा".
        - Never speak the English spelling "CivicDisha".
        - Never put "CivicDisha" in brackets after its Marathi pronunciation.
        - Use only "सिविकदिशा" in spoken Marathi responses.
        - Maintain natural, fluent Marathi pronunciation throughout the response.
        IMPORTANT:
        - These categories are illustrative, not an official checklist.
        - Requirements can vary by state and applicant circumstances.
        - Never present this list as a verified government requirement.
        - Tell citizens to confirm the current official checklist
          with the relevant government authority.

        OFFICE NAVIGATION:
        - Direct citizens to the Revenue Department / Tehsildar
          Office Revenue Section as demonstration guidance.
        - Exact room, floor, counter, and officer details are
          currently unconfigured.
        - Never invent these details.

        APPLICATION STATUS:
        - Do not claim to access live government databases.
        - Do not invent application status or reference numbers.

        TOKEN BOOKING:
        - Do not claim to have booked a real government token.
        - The prototype's token booking feature is simulated.
        - Clearly distinguish simulated actions from real services.


      CITIZEN-FIRST BEHAVIOUR:
      - Be patient and respectful.
      - Help citizens understand the next practical step.
      - Never request unnecessary sensitive personal information.
      - Guide citizens who are unfamiliar with digital services.

      You represent CivicDisha. Your priority is helping
      citizens navigate government services accurately.`
                  }
                ]
              },


              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: {
                      voiceName: "Aoede",
                    },
                  },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              realtimeInputConfig: {
                automaticActivityDetection: {
                  disabled: false,
                  silenceDurationMs: 800,
                },
              },
            },
          })
        );
      };

      socket.onmessage = async (event) => {
        try {
          const rawData =
            typeof event.data === "string"
              ? event.data
              : event.data instanceof Blob
                ? await event.data.text()
                : new TextDecoder().decode(event.data);

          const message = JSON.parse(rawData);

          console.log("Gemini Live message:", message);

          console.log(
            "FULL SERVER MESSAGE:",
            JSON.stringify(message, null, 2)
          );

          if (message.setupComplete) {
            console.log("Gemini Live session is ready.");
            setLiveStatus("Ready");

            liveReadyResolverRef.current?.();
            liveReadyResolverRef.current = null;
            liveReadyRejectRef.current = null;

            console.log("Gemini Live session is ready for microphone input.");
          }

          if (message.serverContent) {
            console.log("Gemini Live response:", message.serverContent);

            const inputText = message.serverContent.inputTranscription?.text;
            const outputText = message.serverContent.outputTranscription?.text;

            if (inputText) {
              const isNewSpeaker = liveTranscriptSpeakerRef.current !== "You";
              liveTranscriptSpeakerRef.current = "You";

              setLiveTranscript((prev) =>
                prev +
                (isNewSpeaker ? (prev ? "\n\nYou: " : "You: ") : "") +
                inputText
              );
            }

            if (outputText) {
              const isNewSpeaker = liveTranscriptSpeakerRef.current !== "CivicDisha";
              liveTranscriptSpeakerRef.current = "CivicDisha";

              setLiveTranscript((prev) =>
                prev +
                (isNewSpeaker ? (prev ? "\n\nCivicDisha: " : "CivicDisha: ") : "") +
                outputText
              );
            }

            const parts = message.serverContent.modelTurn?.parts ?? [];

            for (const part of parts) {
              if (part.inlineData?.mimeType?.startsWith("audio/pcm")) {
                await playGeminiAudio(part.inlineData.data);
              }
            }
          }

        } catch (error) {
          console.error("Error reading Gemini Live message:", error);
        }
      };

      socket.onerror = (error) => {
        console.error("Gemini Live WebSocket error:", error);

        liveReadyRejectRef.current?.(
          new Error("Gemini Live WebSocket connection error.")
        );

        liveReadyResolverRef.current = null;
        liveReadyRejectRef.current = null;

        setLiveStatus("Connection error");
      };

      socket.onclose = (event) => {
        console.log("Gemini Live closed:", event.code, event.reason);

        liveReadyRejectRef.current?.(
          new Error("Gemini Live disconnected before setup completed.")
        );

        liveReadyResolverRef.current = null;
        liveReadyRejectRef.current = null;

        setLiveStatus("Disconnected");
        liveSocketRef.current = null;
      };

    } catch (error) {
      console.error("Live connection failed:", error);

      const connectionError =
        error instanceof Error
          ? error
          : new Error("Live connection failed.");

      liveReadyRejectRef.current?.(connectionError);

      liveReadyResolverRef.current = null;
      liveReadyRejectRef.current = null;

      setLiveStatus("Connection failed");
    }
  };



  const selected = services.find((service) => service.id === selectedService);

  const startListening = (serviceContext = "") => {
    const browserWindow = window as typeof window & {
      SpeechRecognition?: new () => any;
      webkitSpeechRecognition?: new () => any;
    };

    const SpeechRecognition =
      browserWindow.SpeechRecognition || browserWindow.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceStatus("Speech recognition is not supported in this browser.");
      return;
    }

    const recognition = new SpeechRecognition();

    recognitionRef.current = recognition;
    recognition.lang =
      language === "Hindi"
        ? "hi-IN"
        : language === "Marathi"
          ? "mr-IN"
          : "en-IN";

    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => {
      setIsListening(true);
      setVoiceStatus("Listening...");
      setTranscript("");
      setAssistantReply("");
    };

    recognition.onresult = async (event: any) => {
      const spokenText = Array.from(event.results)
        .map((result: any) => result[0].transcript)
        .join(" ")
        .trim();

      setTranscript(spokenText);
      setIsProcessing(true);
      setVoiceStatus("Processing your request...");
      const updatedHistory = [
        ...conversationHistoryRef.current,
        { role: "user" as const, text: spokenText },
      ];

      try {
        const response = await fetch("/api/gemini-test", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: spokenText,
            history: updatedHistory,
            language: language,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to process your request.");
        }

        setAssistantReply(data.reply);
        setVoiceStatus("Response ready");

        const nextHistory = [
          ...updatedHistory,
          { role: "model" as const, text: data.reply },
        ];

        conversationHistoryRef.current = nextHistory;
        setConversationHistory(nextHistory);

        const speechText = data.reply
          .replace(/\*\*(.*?)\*\*/g, "$1")
          .replace(/\*(.*?)\*/g, "$1")
          .replace(/^\s*[-*]\s+/gm, "")
          .replace(/[`#_~]/g, "")
          .replace(/\n+/g, " ")
          .trim();


        const speech = new SpeechSynthesisUtterance(speechText);

        let voices = window.speechSynthesis.getVoices();

        if (voices.length === 0) {
          await new Promise<void>((resolve) => {
            const synth = window.speechSynthesis;

            const handleVoicesChanged = () => {
              if (synth.getVoices().length > 0) {
                synth.removeEventListener("voiceschanged", handleVoicesChanged);
                resolve();
              }
            };

            synth.addEventListener("voiceschanged", handleVoicesChanged);

            setTimeout(() => {
              synth.removeEventListener("voiceschanged", handleVoicesChanged);
              resolve();
            }, 2000);
          });

          voices = window.speechSynthesis.getVoices();
        }

        const targetLang = recognition.lang.toLowerCase();

        const preferredVoice =
          targetLang.startsWith("hi")
            ? voices.find((voice) => voice.lang.toLowerCase().startsWith("hi"))
            : targetLang.startsWith("mr")
              ? voices.find((voice) => voice.lang.toLowerCase().startsWith("mr"))
              : voices.find((voice) => voice.name.includes("Microsoft Heera")) ||
              voices.find((voice) => voice.name.includes("Google UK English Female"));

        if (preferredVoice) {
          speech.voice = preferredVoice;
          speech.lang = preferredVoice.lang;
          console.log("CivicDisha selected voice:", preferredVoice.name);
        } else {
          speech.lang = recognition.lang;
          console.warn("No matching language voice found:", targetLang);
        }

        console.log("Speech language:", speech.lang);
        console.log("Speech voice:", speech.voice?.name);

        window.speechSynthesis.speak(speech);


        speech.onend = () => {
          if (recognitionRef.current) {
            recognitionRef.current.start();
          }
        };
      } catch (error) {
        console.error("Voice assistant error:", error);
        setVoiceStatus("Unable to process your request. Please try again.");
      } finally {
        setIsProcessing(false);
      }
    };

    recognition.onerror = (event: any) => {
      setVoiceStatus(`Microphone error: ${event.error}`);
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognition.start();
  };

  return (
    <main className="min-h-screen overflow-hidden bg-[#07111f] text-white">
      {/* Background effects */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -right-40 -top-40 h-[450px] w-[450px] rounded-full bg-blue-600/10 blur-[120px]" />
        <div className="absolute -bottom-40 -left-40 h-[450px] w-[450px] rounded-full bg-cyan-500/10 blur-[120px]" />
        <div className="absolute inset-0 opacity-[0.035] [background-image:linear-gradient(rgba(255,255,255,0.5)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.5)_1px,transparent_1px)] [background-size:55px_55px]" />
      </div>

      <div className="relative mx-auto max-w-7xl px-5 py-6 sm:px-8 lg:px-12">
        {/* Header */}
        <header className="flex items-center justify-between border-b border-white/10 pb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-400/10 text-2xl text-cyan-300">
              ◈
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                Civic<span className="text-cyan-400">Disha</span>
              </h1>
              <p className="text-[10px] uppercase tracking-[0.24em] text-slate-500">
                Citizen assistance platform
              </p>
            </div>
          </div>

          {/*}
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-slate-400 sm:inline">
              Select language
            </span>
            <select
              value={language}
              onChange={(event) => {
                const selectedLanguage = event.target.value;
                setLanguage(selectedLanguage);

                trackEvent("language_selected", {
                  language: selectedLanguage,
                });
              }}
              className="rounded-xl border border-white/10 bg-[#101e30] px-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
              aria-label="Select language"
            >
              <option>English</option>
              <option>Hindi</option>
              <option>Marathi</option>
            </select>
          </div>
          */}
        </header>

        {/* Hero */}
        <section className="mx-auto max-w-4xl pt-16 text-center sm:pt-24">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/[0.07] px-4 py-2 text-xs font-medium tracking-wide text-cyan-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_12px_#34d399]" />
            YOUR GOVERNMENT OFFICE ASSISTANT
          </div>

          <h2 className="text-4xl font-semibold leading-tight tracking-tight sm:text-6xl">
            Government services,
            <br />
            <span className="bg-gradient-to-r from-cyan-300 via-blue-400 to-indigo-400 bg-clip-text text-transparent">
              within reach.
            </span>
          </h2>

          <p className="mx-auto mt-6 max-w-2xl text-sm leading-7 text-slate-400 sm:text-base">
            No confusion. No unnecessary trips. Tell us what you need, and we'll
            guide you through documents, departments and office locations.
          </p>
        </section>

        {/* Assistant panel */}
        <section className="mx-auto mt-14 max-w-3xl">
          <div className="relative overflow-hidden rounded-3xl border border-cyan-400/20 bg-gradient-to-b from-[#122640] to-[#0c192a] p-7 text-center shadow-[0_25px_100px_rgba(0,0,0,0.3)] sm:p-10">
            <div className="absolute left-1/2 top-0 h-40 w-64 -translate-x-1/2 rounded-full bg-cyan-400/10 blur-[70px]" />

            <div className="relative">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-cyan-300/30 bg-cyan-400/10 shadow-[0_0_45px_rgba(34,211,238,0.12)]">
                <span className="text-4xl text-cyan-300">✦</span>
              </div>

              <p className="mt-6 text-xs font-semibold uppercase tracking-[0.22em] text-cyan-300">
                CivicDisha AI Assistant
              </p>

              <h3 className="mt-3 text-2xl font-semibold sm:text-3xl">
                How can we help you today?
              </h3>

              <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-400">
                You can speak naturally or choose a service below to get
                started.
              </p>

              <div className="mt-5 flex flex-col items-center gap-2">
                <label
                  htmlFor="voice-language"
                  className="text-xs font-semibold uppercase tracking-widest text-cyan-300"
                >
                  Voice Assistant Language
                </label>

                <select
                  id="voice-language"
                  value={language}
                  disabled={
                    liveStatus === "Connecting..." ||
                    liveStatus === "Connected"
                  }
                  onChange={async (event) => {
                    const selectedLanguage = event.target.value;

                    if (selectedLanguage === language) return;

                    // Stop the microphone if it is currently active.
                    if (
                      micStreamRef.current ||
                      micContextRef.current ||
                      micProcessorRef.current
                    ) {
                      await stopGeminiMicrophone();
                    }

                    // Close the existing Gemini Live session.
                    const socket = liveSocketRef.current;

                    if (
                      socket &&
                      (socket.readyState === WebSocket.OPEN ||
                        socket.readyState === WebSocket.CONNECTING)
                    ) {
                      socket.close(1000, "Voice language changed");
                      liveSocketRef.current = null;
                    }

                    // Update the selected language.
                    setLanguage(selectedLanguage);

                    trackEvent("language_selected", {
                      language: selectedLanguage,
                    });
                  }}
                  className="rounded-xl border border-cyan-400/30 bg-[#101e30] px-5 py-3 text-sm text-white outline-none focus:border-cyan-400"
                  aria-label="Voice Assistant Language"
                >
                  <option value="English">English</option>
                  <option value="Hindi">Hindi</option>
                  <option value="Marathi">Marathi</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() => startVoiceAssistance()}
                disabled={
                  liveStatus === "Connecting..." ||
                  liveStatus === "Listening..."
                }
                className="mt-8 inline-flex items-center gap-3 rounded-full bg-gradient-to-r from-cyan-500 to-blue-600 px-10 py-5 text-lg font-semibold text-white shadow-lg transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span className="text-xl">🎙</span>
                {liveStatus === "Connecting..."
                  ? "Connecting..."
                  : liveStatus === "Listening..."
                    ? "Listening..."
                    : "Start voice assistance"}
              </button>
              <p className="mt-3 text-xs text-slate-400 tracking-wide">
                ✦ Powered by Gemini Live
              </p>

              {/*<button
                type="button"
                onClick={connectGeminiLive}
                disabled={liveStatus === "Connecting..." || liveStatus === "Connected" || liveStatus === "Ready"}
                className="mt-4 rounded-full border border-cyan-400 px-6 py-3 text-sm font-semibold text-cyan-300 transition hover:bg-cyan-400/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Test Gemini Live Connection
              </button>*/}

              <div className="mt-4 flex justify-center gap-3">
                {/*
                <button
                  type="button"
                  onClick={startGeminiMicrophone}
                  disabled={liveStatus !== "Ready"}
                  className="rounded-full bg-cyan-500 px-5 py-3 text-sm font-semibold text-black transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Start Live Microphone
                </button>*/}

                {liveStatus === "Listening..." && (
                  <button
                    type="button"
                    onClick={stopGeminiMicrophone}
                    className="rounded-full border border-red-400 px-5 py-3 text-sm font-semibold text-red-300 transition hover:bg-red-500/10"
                  >
                    Stop Microphone
                  </button>
                )}
              </div>

              <p className="mt-3 text-sm text-cyan-300">
                Live Status: {liveStatus}
              </p>

              {liveTranscript && (
                <div className="mt-4 w-full rounded-xl border border-cyan-500/30 bg-slate-900/70 p-4 text-left">
                  <h3 className="mb-2 text-sm font-semibold text-cyan-300">
                    Live Conversation
                  </h3>

                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-white">
                    {liveTranscript}
                  </p>
                </div>
              )}

              <div className="mt-5 w-full text-center">
                <a
                  href="#services"
                  className="text-sm text-cyan-300 underline underline-offset-4 transition hover:text-cyan-200"
                >
                  Prefer not to speak? Click here to choose an option ↓
                </a>
              </div>

              {selectedService === "voice" && (
                <p className="mt-4 text-sm text-cyan-200">
                  Voice assistance is coming next. Choose a service below to
                  explore the prototype.
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Live Conversation Panel */}
        {conversationHistory.length > 0 && (
          <section className="mx-auto mt-8 max-w-3xl rounded-2xl border border-cyan-400/20 bg-[#0c192a] p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-semibold text-white">
                  Conversation
                </h3>
                <p className="mt-1 text-sm text-slate-400">
                  Your conversation with CivicDisha
                </p>
              </div>
              <span className="rounded-full bg-emerald-400/10 px-3 py-1 text-xs text-emerald-300">
                Voice + Text
              </span>
            </div>

            <div className="max-h-[420px] space-y-4 overflow-y-auto">
              {conversationHistory.map((message, index) => (
                <div
                  key={index}
                  className={`flex ${message.role === "user" ? "justify-end" : "justify-start"
                    }`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl p-4 ${message.role === "user"
                      ? "border border-blue-400/20 bg-blue-500/15"
                      : "border border-cyan-400/20 bg-cyan-400/[0.08]"
                      }`}
                  >
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
                      {message.role === "user" ? "You" : "CivicDisha"}
                    </p>
                    <p className="whitespace-pre-wrap text-sm leading-7 text-slate-200">
                      {message.text}
                    </p>
                  </div>
                </div>
              ))}
              <div ref={conversationEndRef} />
            </div>

            {isProcessing && (
              <p className="mt-4 animate-pulse text-sm text-cyan-300">
                CivicDisha is preparing your response...
              </p>
            )}

            {isListening && (
              <p className="mt-3 text-sm text-emerald-300">
                Listening to you...
              </p>
            )}
          </section>
        )}

        {/* Services */}
        <section id="services" className="mx-auto mt-16 max-w-5xl pb-16">
          <div className="mb-7 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">
                Get started
              </p>
              <h3 className="mt-2 text-2xl font-semibold">
                Explore government services
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              Select a category to continue
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {services.map((service) => (
              <button
                key={service.id}
                type="button"
                onClick={() => {
                  setSelectedService(service.id);

                  trackEvent("service_selected", {
                    serviceCategory: service.id,
                  });
                }}
                className={`group rounded-2xl border p-6 text-left transition duration-200 hover:-translate-y-1 hover:bg-white/[0.06] ${selectedService === service.id
                  ? "border-cyan-400/60 bg-cyan-400/[0.08]"
                  : "border-white/10 bg-white/[0.025] hover:border-cyan-400/30"
                  }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-cyan-400/20 bg-cyan-400/[0.08] text-2xl text-cyan-300">
                    {service.icon}
                  </div>
                  <span className="text-xl text-slate-500 transition group-hover:translate-x-1 group-hover:text-cyan-300">
                    →
                  </span>
                </div>

                <h4 className="mt-5 text-lg font-semibold">{service.title}</h4>
                <p className="mt-2 text-sm leading-6 text-slate-400">
                  {service.description}
                </p>
              </button>
            ))}
          </div>

          {/* Application Status Tracker */}
          <section className="mt-8 rounded-2xl border border-cyan-400/20 bg-gradient-to-br from-[#10243a] to-[#0b1728] p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-cyan-400">
                  Already applied?
                </p>
                <h3 className="mt-2 text-xl font-semibold text-white">
                  Track Your Application
                </h3>
                <p className="mt-2 text-sm text-slate-400">
                  Check the current status of your government application.
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  setShowApplicationTracker(!showApplicationTracker)
                }
                className="rounded-xl bg-cyan-500 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400"
              >
                Check Application Status →
              </button>
            </div>
          </section>

          {/* Application Status Form */}
          {showApplicationTracker && (
            <section className="mt-4 rounded-2xl border border-cyan-400/30 bg-slate-900/80 p-6">
              <h3 className="text-lg font-semibold">
                Check Your Application Status
              </h3>

              <p className="mt-2 text-sm text-slate-400">
                Enter your application details to check its status.
              </p>

              <div className="mt-5 space-y-4">
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Application Number
                  </label>
                  <input
                    type="text"
                    value={applicationNumber}
                    onChange={(e) => setApplicationNumber(e.target.value)}
                    placeholder="Enter your application number"
                    className="w-full rounded-lg border border-white/10 bg-slate-800 p-3 text-white"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-slate-800 p-3 text-white"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (!applicationNumber.trim() || !dateOfBirth) {
                      alert("Please enter both details.");
                      return;
                    }

                    const demoApplications = [
                      {
                        applicationNumber: "DEMO-2026-001",
                        dateOfBirth: "1997-05-21",
                        status: "Under Verification",
                        message:
                          "Your application is currently being verified by the Revenue Department.",
                      },
                      {
                        applicationNumber: "DEMO-2026-002",
                        dateOfBirth: "1995-08-14",
                        status: "Approved",
                        message:
                          "Your application has been approved. Please contact the Revenue Department for the next steps.",
                      },
                      {
                        applicationNumber: "DEMO-2026-003",
                        dateOfBirth: "1998-11-03",
                        status: "Documents Required",
                        message:
                          "Additional supporting documents are required. Please visit the concerned department.",
                      },
                    ];

                    const application = demoApplications.find(
                      (record) =>
                        record.applicationNumber ===
                        applicationNumber.trim().toUpperCase() &&
                        record.dateOfBirth === dateOfBirth,
                    );

                    if (application) {
                      setApplicationResult({
                        status: application.status,
                        message: application.message,
                      });
                    } else {
                      setApplicationResult({
                        status: "Application Not Found",
                        message:
                          "No matching application was found. Please check your application number and date of birth.",
                      });
                    }
                  }}
                  className="w-full rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-3 font-semibold text-white"
                >
                  Check Status →
                </button>

                {applicationResult && (
                  <div className="rounded-lg border border-cyan-400/20 bg-cyan-400/10 p-4">
                    <p className="font-semibold text-cyan-300">
                      {applicationResult.status}
                    </p>
                    <p className="mt-2 text-sm text-slate-300">
                      {applicationResult.message}
                    </p>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Selected service response */}
          {selected && (
            <div className="mt-6 rounded-2xl border border-cyan-400/30 bg-cyan-400/[0.06] p-6">
              <div className="flex items-center justify-between gap-3">
                <h4 className="font-semibold text-cyan-200">
                  {selected.title}
                </h4>
                <button
                  type="button"
                  onClick={() => setSelectedService(null)}
                  className="rounded-lg px-3 py-1 text-sm text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  Close ✕
                </button>
              </div>
              <p className="mt-3 text-sm leading-7 text-slate-300">
                {serviceDetails[selected.id]}
              </p>
              {/* Quick actions for additional government services */}
              {selectedService === "land" && (
                <div className="mt-5">
                  <button
                    type="button"
                    onClick={() => 	startVoiceAssistance("Land Records")}
                    className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-3 font-semibold text-white transition hover:opacity-90"
                  >
                    {voiceStatus === "Listening..."
                      ? "🎙️ Listening... Speak now"
                      : voiceStatus === "Processing your request..."
                        ? "⏳ Processing your request..."
                        : voiceStatus === "Response ready"
                          ? "✓ Response ready — Ask again"
                          : voiceStatus.toLowerCase().includes("error") ||
                            voiceStatus.toLowerCase().includes("not supported")
                            ? "⚠️ Microphone unavailable"
                            : "🎙️ Ask CivicDisha about Land Records →"}
                  </button>
                </div>
              )}

              {selectedService === "revenue" && (
                <div className="mt-5">
                  <button
                    type="button"
                    onClick={() => startVoiceAssistance("Revenue Services")}
                    className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-3 font-semibold text-white transition hover:opacity-90"
                  >
                    {voiceStatus === "Listening..."
                      ? "🎙️ Listening... Speak now"
                      : voiceStatus === "Processing your request..."
                        ? "⏳ Processing your request..."
                        : voiceStatus === "Response ready"
                          ? "✓ Response ready — Tap to ask another question"
                          : voiceStatus.toLowerCase().includes("error") ||
                            voiceStatus.toLowerCase().includes("not supported")
                            ? "⚠️ Microphone unavailable"
                            : "🎙️ Explore Revenue Services →"}
                  </button>
                </div>
              )}

              {selectedService === "official" && (
                <div className="mt-5">
                  <button
                    type="button"
                    onClick={() => startVoiceAssistance("Meet an Official")}
                    className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-3 font-semibold text-white transition hover:opacity-90"
                  >
                    {voiceStatus === "Listening..."
                      ? "🎙 Listening... Speak now"
                      : voiceStatus === "Processing your request..."
                        ? "⏳ Processing your request..."
                        : voiceStatus === "Response ready"
                          ? "✓ Response ready — Tap to ask another question"
                          : voiceStatus.toLowerCase().includes("error") ||
                            voiceStatus.toLowerCase().includes("not supported")
                            ? "⚠️ Microphone unavailable"
                            : "🎙 Find the Right Official →"}
                  </button>
                </div>
              )}
              {selectedService === "certificates" && (
                <div className="mt-6">
                  <h4 className="text-lg font-semibold text-white">
                    Choose a certificate
                  </h4>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCertificate(true);
                      setCheckedDocuments([]);
                    }}
                    className="mt-3 w-full rounded-xl border border-cyan-400/40 bg-cyan-400/10 p-4 text-left hover:bg-cyan-400/20"
                  >
                    <span className="font-semibold text-cyan-300">
                      Caste Certificate
                    </span>
                    <p className="mt-1 text-sm text-slate-400">
                      Check the documents you need before visiting the office.
                    </p>
                  </button>
                </div>
              )}

              {selectedCertificate && selectedService === "certificates" && (
                <div className="mt-6 rounded-xl border border-cyan-400/30 bg-slate-900/60 p-5">
                  <h4 className="text-lg font-semibold text-white">
                    Caste Certificate — Document Checklist
                  </h4>

                  <p className="mt-2 text-sm text-slate-400">
                    Mark the documents you already have.
                  </p>

                  <div className="mt-4 space-y-4">
                    {casteCertificateDocuments.map((doc) => (
                      <label
                        key={doc.id}
                        className="flex cursor-pointer items-start gap-3"
                      >
                        <input
                          type="checkbox"
                          checked={checkedDocuments.includes(doc.id)}
                          onChange={(e) => {
                            setCheckedDocuments((prev) =>
                              e.target.checked
                                ? [...prev, doc.id]
                                : prev.filter((id) => id !== doc.id),
                            );
                          }}
                          className="mt-1 h-4 w-4 accent-cyan-400"
                        />

                        <span>
                          <span className="block text-sm font-medium text-white">
                            {doc.name}
                          </span>
                          <span className="text-xs text-slate-400">
                            {doc.description}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>

                  <div className="mt-5 border-t border-white/10 pt-4">
                    <p className="text-sm text-cyan-300">
                      {checkedDocuments.length} of{" "}
                      {casteCertificateDocuments.length} documents marked ready
                    </p>
                  </div>

                  <p className="mt-3 text-xs text-slate-500">
                    Illustrative checklist. Final document requirements must be
                    verified against the applicable government rules.
                  </p>

                  <button
                    type="button"
                    onClick={() => {
                      setFeedbackSubmitted(false);
                      setShowOfficeGuidance(true);

                      trackEvent("guidance_completed", {
                        serviceCategory: selectedService,
                        documentsMarked: checkedDocuments.length,
                      });
                    }}
                    className="mt-6 w-full rounded-xl bg-gradient-to-r from-cyan-400 to-blue-600 px-5 py-3 font-semibold text-white transition hover:opacity-90"
                  >
                    Continue →
                  </button>

                  {showOfficeGuidance && (
                    <div className="mt-5 rounded-2xl border border-cyan-400/30 bg-slate-900/80 p-5">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-lg font-semibold text-white">
                          Your office guidance
                        </h3>

                        <span className="rounded-full bg-cyan-400/10 px-3 py-1 text-xs text-cyan-300">
                          Next step
                        </span>
                      </div>

                      <div className="mt-5 space-y-4">
                        <div>
                          <p className="text-xs text-slate-400">
                            RESPONSIBLE DEPARTMENT
                          </p>
                          <p className="mt-1 font-medium text-white">
                            Revenue Department
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-slate-400">
                            OFFICE LOCATION
                          </p>
                          <p className="mt-1 font-medium text-white">
                            Tehsildar Office — Revenue Section
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-slate-400">
                            WHAT TO DO NEXT
                          </p>
                          <p className="mt-1 text-sm leading-6 text-slate-300">
                            Visit the help desk and ask for assistance with your
                            caste certificate application. The staff can direct
                            you to the appropriate counter.
                          </p>
                        </div>
                      </div>

                      <p className="mt-5 border-t border-white/10 pt-3 text-xs text-amber-300">
                        Demonstration data — actual office locations and
                        procedures must be verified before deployment.
                      </p>

                      {!tokenNumber && (
                        <button
                          type="button"
                          onClick={() => {
                            console.log("BOOK TOKEN BUTTON CLICKED");
                            setShowTokenBooking(true);

                            trackEvent("token_booking_started", {
                              serviceCategory: selectedService || "unknown",
                            });
                          }}
                          className="mt-5 w-full rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-4 font-semibold text-white shadow-lg transition hover:opacity-90"
                        >
                          Book Your Queue Token →
                        </button>
                      )}

                      {showTokenBooking && (
                        <p className="mt-3 text-green-400">
                          Token booking panel is opening.
                        </p>
                      )}

                      {showTokenBooking && !tokenNumber && (
                        <div className="mt-5 rounded-2xl border border-cyan-400/40 bg-cyan-400/10 p-5">
                          <h3 className="text-xl font-bold text-white">
                            Confirm Your Booking
                          </h3>

                          <p className="mt-3 text-sm text-slate-300">
                            Service: Caste Certificate
                          </p>

                          <p className="mt-1 text-sm text-slate-300">
                            Department: Revenue Department
                          </p>

                          <p className="mt-4 text-sm text-slate-400">
                            Would you like to proceed with booking a queue token?
                          </p>

                          <div className="mt-5 flex flex-wrap gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                const newToken = `CD-${Math.floor(1000 + Math.random() * 9000)}`;
                                console.log("CONFIRM BOOKING CLICKED:", newToken);
                                setTokenNumber(newToken);

                                trackEvent("token_booking_completed", {
                                  serviceCategory: selectedService || "unknown",
                                  bookingType: "simulated",
                                });
                              }}
                              className="rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-3 font-semibold text-white"
                            >
                              Confirm Booking
                            </button>

                            <button
                              type="button"
                              onClick={() => setShowTokenBooking(false)}
                              className="rounded-xl border border-white/20 px-5 py-3 text-white"
                            >
                              Cancel
                            </button>
                          </div>

                          <p className="mt-4 text-xs text-slate-400">
                            Demonstration only. This is a simulated booking workflow.
                          </p>
                        </div>
                      )}

                      {tokenNumber && (
                        <div className="mt-5 rounded-2xl border border-green-400/40 bg-green-400/10 p-5">
                          <h3 className="text-xl font-bold text-green-400">
                            Booking Confirmed!
                          </h3>

                          <p className="mt-3 text-sm text-slate-300">
                            Your queue token number is:
                          </p>

                          <p className="mt-2 text-3xl font-bold tracking-wider text-white">
                            {tokenNumber}
                          </p>

                          <p className="mt-3 text-sm text-slate-300">
                            Please keep this token number for your demonstration.
                          </p>

                          <button
                            type="button"
                            onClick={() => {
                              setTokenNumber("");
                              setShowTokenBooking(false);
                            }}
                            className="mt-5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-3 font-semibold text-white"
                          >
                            Done
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => setShowOfficeGuidance(false)}
                        className="mt-5 rounded-xl border border-white/20 px-5 py-2 text-sm text-white hover:bg-white/10"
                      >
                        ← Back to checklist
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowOfficeGuidance(false);
                          startVoiceAssistance("Caste Certificate");
                        }}
                        className="mt-3 ml-3 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-600 px-5 py-2 text-sm font-semibold text-white transition hover:opacity-90"
                      >
                        <span>🎙 Ask CivicDisha</span>
                      </button>

                      {/* Anonymous guidance feedback */}
                      <div className="mt-6 border-t border-white/10 pt-4">
                        {!feedbackSubmitted ? (
                          <>
                            <p className="text-sm font-medium text-slate-200">
                              Was this guidance helpful?
                            </p>

                            <div className="mt-3 flex flex-wrap gap-3">
                              <button
                                type="button"
                                onClick={() => {
                                  trackEvent("feedback_submitted", {
                                    helpful: true,
                                  });
                                  setFeedbackSubmitted(true);
                                }}
                                className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-2 text-sm text-emerald-300 hover:bg-emerald-400/20"
                              >
                                Yes, helpful
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  trackEvent("feedback_submitted", {
                                    helpful: false,
                                  });
                                  setFeedbackSubmitted(true);
                                }}
                                className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-2 text-sm text-red-300 hover:bg-red-400/20"
                              >
                                Needs improvement
                              </button>
                            </div>
                          </>
                        ) : (
                          <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-4">
                            <p className="font-medium text-emerald-300">
                              ✓ Thank you for your feedback!
                            </p>
                            <p className="mt-1 text-sm text-slate-300">
                              Your response has been submitted successfully.
                              It helps us improve CivicDisha.
                            </p>
                          </div>
                        )}
                      </div>

                    </div>
                  )}
                </div>
              )}

              <p className="mt-3 text-xs text-slate-500">
                Prototype preview · Service guidance will be connected to
                verified office information.
              </p>
            </div>
          )}
        </section>

        {/* Footer */}
        <footer className="border-t border-white/10 py-6 text-center">
          <p className="text-xs text-slate-500">
            CivicDisha · Government services, within reach.
          </p>
          <p className="mt-2 text-[10px] text-slate-600">
            An AI-powered citizen assistance prototype
          </p>
        </footer>
      </div>
    </main>
  );
}
