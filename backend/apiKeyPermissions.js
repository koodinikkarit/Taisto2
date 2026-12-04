// Shared by authorization, persistence and the API key settings page.
export const restOperatorPermissions = [
  ["video.connect", "Kytke video", "POST", /^\/con-ports\/[^/]+\/video-connection\/?$/i],
  ["video.disconnect", "Katkaise videokytkentä", "DELETE", /^\/con-ports\/[^/]+\/video-connection\/?$/i],
  ["kvm.connect", "Kytke KVM", "POST", /^\/cpu-ports\/[^/]+\/kwm-connection\/?$/i],
  ["kvm.disconnect", "Katkaise KVM-kytkentä", "DELETE", /^\/cpu-ports\/[^/]+\/kwm-connection\/?$/i],
  ["group.execute", "Suorita näyttöryhmä", "POST", /^\/con-groups\/[^/]+\/execute\/?$/i],
  ["defaultState.execute", "Suorita oletustila", "POST", /^\/default-states\/[^/]+\/execute\/?$/i]
];

export const projectorCommands = [
  ["power_toggle", "Vaihda virtatilaa"],
  ["power_on", "Käynnistä tykki"],
  ["power_off", "Sammuta tykki"],
  ["input_video", "Vaihda lähteeksi Video"],
  ["input_a", "Vaihda lähteeksi Tulo A"],
  ["input_b", "Vaihda lähteeksi Tulo B"],
  ["input_c", "Vaihda lähteeksi Tulo C"],
  ["input_d", "Vaihda lähteeksi Tulo D"],
  ["freeze", "Pysäytä tai jatka kuvaa"],
  ["picture_blank", "Pimennä tai palauta kuva"]
];
export const projectorStatusPermission = "projector.status";
const projectorPermissionId = command => `projector.${command}`;
export const projectorCommandAllowed = (permissions, command) =>
  projectorCommands.some(([id]) => id === command) && permissions.includes(projectorPermissionId(command));

export const apiKeyPermissionGroups = [
  { title: "Matriisin ohjaus", items: restOperatorPermissions.map(([id, label]) => [id, label]) },
  { title: "Tykin ohjaus", items: [
    [projectorStatusPermission, "Lue virtatila ja aktiivinen lähde"],
    ...projectorCommands.map(([id, label]) => [projectorPermissionId(id), label])
  ] }
];
const knownPermissions = new Set(apiKeyPermissionGroups.flatMap(group => group.items.map(([id]) => id)));

export function validApiKeyPermissions(permissions) {
  return Array.isArray(permissions) && permissions.length <= knownPermissions.size &&
    permissions.every(permission => knownPermissions.has(permission)) && new Set(permissions).size === permissions.length;
}

export function normalizeApiKeyPermissions(permissions) {
  return Array.isArray(permissions)
    ? [...new Set(permissions.filter(permission => knownPermissions.has(permission)))]
    : [];
}

// Fixed list for v14 and pre-permission JSON backups. Do not add future rights here.
export const legacyApiKeyPermissions = Object.freeze([
  "video.connect", "video.disconnect", "kvm.connect", "kvm.disconnect", "group.execute", "defaultState.execute",
  "projector.status", "projector.power_toggle", "projector.power_on", "projector.power_off",
  "projector.input_video", "projector.input_a", "projector.input_b", "projector.input_c", "projector.input_d",
  "projector.freeze", "projector.picture_blank"
]);
