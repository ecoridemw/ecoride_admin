export const EMERGENCY_ORDER_KEY = 'Showcase:EmergencyDisplayOrder';
export const emergencyOrderQueryKey = ['clientConfig', 'showcaseEmergencyDisplayOrder'] as const;

export function validEmergencyOrder(order: unknown): order is number {
  return (
    typeof order === 'number' && Number.isInteger(order) && order >= -2147483648 && order <= 2147483647
  );
}

export function validateEmergencyOrder(value: string, dataType: string) {
  return dataType === 'int' && /^[+-]?\d+$/.test(value.trim()) && validEmergencyOrder(Number(value))
    ? null
    : 'Enter a whole number from -2147483648 to 2147483647 using the int data type.';
}
