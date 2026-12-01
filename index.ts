import type { ExtensionAPI } from "@oh-my-pi/pi-coding-agent";
import { addProviderFlow } from "./src/flows/add.ts";
import { deleteProviderFlow } from "./src/flows/delete.ts";
import { editProviderFlow } from "./src/flows/edit.ts";
import { MODELS_JSON_PATH } from "./src/config.ts";
import { selectOne } from "./src/ui/select.ts";

export default function customProviderWizard(pi: ExtensionAPI) {
	pi.registerCommand("custom-provider", {
		description: `Wizard for adding, editing, or deleting custom providers in ${MODELS_JSON_PATH}`,
		handler: async (_args, ctx) => {
			const action = await selectOne(ctx, "Custom providers", ["Add provider", "Edit provider", "Delete provider"]);
			if (!action) return;
			if (action === "Edit provider") {
				await editProviderFlow(ctx);
				return;
			}
			if (action === "Delete provider") {
				await deleteProviderFlow(ctx);
				return;
			}
			await addProviderFlow(ctx);
		},
	});
}
