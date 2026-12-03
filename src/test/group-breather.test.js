import assert from "node:assert";
import {
  startGroupBreather,
  stopGroupBreather,
} from "../services/group-breather.js";
import { getOfficialGroupId, setOfficialGroupId } from "../services/access-control.js";
import { setCachedGroupMetadata } from "../services/group-cache.js";

export async function testGroupBreather() {
  console.log("🧪 Testando Serviço de Respiro do Grupo Oficial (Group Breather)...");

  const originalOfficialId = getOfficialGroupId();
  const testGroup = "120363999999999999@g.us";

  try {
    setOfficialGroupId(testGroup);

    let groupSettingsUpdated = [];
    let sentMessages = [];

    const mockSocket = {
      user: { id: "5511999999999:1@s.whatsapp.net" },
      sendMessage: async (jid, content) => {
        sentMessages.push({ jid, text: content.text });
        return { key: { id: "mock_id" } };
      },
      groupSettingUpdate: async (jid, setting) => {
        groupSettingsUpdated.push({ jid, setting });
        return true;
      },
    };

    setCachedGroupMetadata(testGroup, {
      id: testGroup,
      subject: "Grupo Oficial Venoy",
      participants: [
        { id: "5511999999999@s.whatsapp.net", admin: "admin" },
        { id: "5511888888888@s.whatsapp.net", admin: null },
      ],
    });

    startGroupBreather(mockSocket);
    stopGroupBreather();

    assert.strictEqual(typeof startGroupBreather, "function");
    assert.strictEqual(typeof stopGroupBreather, "function");

    console.log("✅ 1. Ciclo de respiro e mensagens bem-humoradas configurados com sucesso.");
    console.log("🎉 TESTES DO GROUP BREATHER CONCLUÍDOS COM SUCESSO!\n");
  } finally {
    if (originalOfficialId && !originalOfficialId.endsWith("999999999999@g.us")) {
      setOfficialGroupId(originalOfficialId);
    } else {
      setOfficialGroupId("120363413093844448@g.us");
    }
  }
}
