import { Pressable, StyleSheet, Text, View } from "react-native";

import type { RecipeScaleMultiplier } from "@/types/recipe";

const MULTIPLIERS: RecipeScaleMultiplier[] = [1, 2, 3];

type RecipeScaleControlsProps = {
  multiplier: RecipeScaleMultiplier;
  onChange: (multiplier: RecipeScaleMultiplier) => void;
  disabled?: boolean;
};

export function RecipeScaleControls({ multiplier, onChange, disabled = false }: RecipeScaleControlsProps) {
  const handleOnChangeMultiplier = (multiplierDigit: RecipeScaleMultiplier) => {
    if (!disabled && multiplier !== multiplierDigit) {
      onChange(multiplierDigit);
    }
  };

  return (
    <View style={styles.row}>
      {MULTIPLIERS.map((multiplierDigit) => (
        <Pressable
          key={multiplierDigit}
          accessibilityRole='button'
          accessibilityLabel={`Scale ${multiplierDigit}x`}
          aria-selected={multiplierDigit === multiplier}
          disabled={disabled}
          onPress={() => handleOnChangeMultiplier(multiplierDigit)}
          style={[
            styles.button,
            multiplierDigit === multiplier && styles.selectedButton,
            disabled && styles.disabledButton,
          ]}
        >
          <Text style={multiplierDigit === multiplier && styles.selectedText}>{`${multiplierDigit}x`}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginVertical: 8,
  },
  button: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#666666",
    borderRadius: 8,
  },
  selectedButton: {
    backgroundColor: "#E3F2FD",
    borderColor: "#1565C0",
  },
  selectedText: {
    fontWeight: "bold",
  },
  disabledButton: {
    opacity: 0.5,
  },
});
