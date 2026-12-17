export interface EngineInfo {
  readonly name: string;
  readonly purpose: string;
}

export function describeEngine(): EngineInfo {
  return {
    name: 'notifications',
    purpose:
      'Notifications: the only code that sends messages. Other engines queue outbox messages in their own transactions; a sender job delivers them by push and email.',
  };
}
