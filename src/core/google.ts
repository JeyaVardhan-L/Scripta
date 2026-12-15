/**
 * OAuth "Web application" client id from the Scripta Google Cloud project. It is public by design
 * (it ships in every web page that signs in with Google), so it lives in the code, not in secrets.
 * The phone passes it as webClientId; the website uses it directly. Empty means Drive sync is hidden.
 */
export const GOOGLE_WEB_CLIENT_ID: string = '280012942330-7kldulg5o8bagv4ahm4g2a5g5kvi1s2n.apps.googleusercontent.com';
