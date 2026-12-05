declare namespace NodeJS {
  interface ProcessEnv {
    BACKEND_INTERNAL_URL?: string;
    NEXT_PUBLIC_FIREBASE_API_KEY?: string;
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?: string;
    NEXT_PUBLIC_FIREBASE_PROJECT_ID?: string;
    NEXT_PUBLIC_FIREBASE_APP_ID?: string;
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?: string;
    NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID?: string;
    DOCKER?: string;
    NODE_ENV?: 'development' | 'production' | 'test';
  }
}
