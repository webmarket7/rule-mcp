export class McpConfig {
  readonly apiKey: string;
  readonly accountKeys: Map<string, string>;

  constructor(apiKey: string, accountKeys: Map<string, string>) {
    this.apiKey = apiKey;
    this.accountKeys = accountKeys;
  }
}

export function createConfig(): McpConfig {
  const primary = process.env.RULECOM_API_KEY || "";
  const accountKeys = new Map<string, string>();

  for (const [key, value] of Object.entries(process.env)) {
    const match = key.match(/^RULECOM_API_KEY_ACCOUNT_(\d+)$/);
    if (match && value) {
      accountKeys.set(`account_${match[1]}`, value);
    }
  }

  return new McpConfig(primary, accountKeys);
}
