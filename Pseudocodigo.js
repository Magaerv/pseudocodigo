import sanityClient from "@sanity/client";
import fetch from "node-fetch";
import { summarizeWithLLM } from "./llm";

const client = sanityClient({
  projectId: "xxx",
  dataset: "production",
  token: "SANITY_API_TOKEN",
  useCdn: false,
});

async function handleWebhook(event) {
  const doc = event.result;
  const prevDoc = event.previous || {};

  if (doc.body !== prevDoc.body) {
    if (event.transition === "create" || event.transition === "update") {
      const sourceContent = await fetchDocument(doc.url);

      const summary = await summarizeWithLLM(sourceContent, "markdown_format");

      await client
        .patch(doc._id)
        .setIfMissing({ summaries: [] })
        .append("summaries", [{ _key: generateKey(doc._id), text: summary }])
        .commit();
    } else if (event.transition === "delete") {
      await client
        .patch(doc._id)
        .unset([`summaries[_key=="${doc._id}"]`])
        .commit();
    }
  }
}

async function fetchDocument(url) {
  const response = await fetch(url);
  const contentType = response.headers.get("content-type");

  if (contentType.includes("application/pdf")) {
    return await parsePDF(await response.arrayBuffer());
  } else {
    return await response.text();
  }
}

function generateKey(id) {
  return `summary_${id}_${Date.now()}`;
}
