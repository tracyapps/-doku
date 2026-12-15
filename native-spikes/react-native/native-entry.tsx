import { createAsyncStorage } from "@react-native-async-storage/async-storage";
import { AppRegistry, Share, StyleSheet } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Player } from "./Player";
import { createNativePlatform } from "./native-platform";

const logo = require("../../app/public/assets/brand/doku-app-icon-192.png");
const storage = createAsyncStorage("doku-renderer-proof");
const platform = createNativePlatform(storage, async (message) => {
  const result = await Share.share({ message });
  return result.action === Share.dismissedAction ? "cancelled" : "shared";
});

function NativeProof() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.window}>
        <Player platform={platform} logo={logo} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  window: { flex: 1, backgroundColor: "#20201f" },
});

AppRegistry.registerComponent("DokuRendererProof", () => NativeProof);
