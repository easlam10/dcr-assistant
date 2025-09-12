/**
 * AI Model Configuration
 * Centralized configuration for AI model selection
 */

// Supported AI models
export const SUPPORTED_MODELS = {
  GPT_4O: "gpt-4o",
  CLAUDE_4_SONNET: "claude-sonnet-4-20250514",
};

// Default model
export const DEFAULT_MODEL = SUPPORTED_MODELS.CLAUDE_4_SONNET;

/**
 * Get the AI model from environment variables
 * @returns {string} The selected AI model
 */
export function getAIModel() {
  const model = process.env.AI_MODEL || DEFAULT_MODEL;

  // Validate the model
  if (!Object.values(SUPPORTED_MODELS).includes(model)) {
    console.warn(
      `⚠️ Unsupported AI model: ${model}. Using default: ${DEFAULT_MODEL}`
    );
    return DEFAULT_MODEL;
  }

  return model;
}

/**
 * Get model display name
 * @param {string} model - The model identifier
 * @returns {string} Human-readable model name
 */
export function getModelDisplayName(model) {
  const displayNames = {
    [SUPPORTED_MODELS.GPT_4O]: "GPT-4o",
    [SUPPORTED_MODELS.CLAUDE_4_SONNET]: "Claude 4 Sonnet",
  };

  return displayNames[model] || model;
}

/**
 * Check if required API keys are available for the selected model
 * @param {string} model - The model identifier
 * @returns {boolean} True if API key is available
 */
export function hasRequiredAPIKey(model) {
  if (model === SUPPORTED_MODELS.GPT_4O) {
    return !!process.env.GPT_API_KEY;
  } else if (model === SUPPORTED_MODELS.CLAUDE_4_SONNET) {
    return !!process.env.CLAUDE_API_KEY;
  }
  return false;
}

/**
 * Get model configuration info
 * @returns {object} Model configuration information
 */
export function getModelConfig() {
  const model = getAIModel();
  const hasKey = hasRequiredAPIKey(model);

  return {
    model,
    displayName: getModelDisplayName(model),
    hasRequiredAPIKey: hasKey,
    supportedModels: Object.values(SUPPORTED_MODELS).map((m) => ({
      id: m,
      displayName: getModelDisplayName(m),
      hasAPIKey: hasRequiredAPIKey(m),
    })),
  };
}
