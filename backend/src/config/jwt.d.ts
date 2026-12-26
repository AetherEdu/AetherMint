export declare const MIN_JWT_SECRET_LENGTH: number;
export declare const INSECURE_JWT_SECRETS: Set<string>;
export declare function validateJwtSecret(secret?: string): string;
export declare function getJwtSecret(): string;
export declare function assertJwtSecretConfigured(): string;
