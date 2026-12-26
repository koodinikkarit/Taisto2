import React from "react";
import { gql, useMutation } from "@apollo/client";
import { useI18n } from "../i18n";

const CREATE_DIAGRAM = gql`
  mutation createDiagram($slug: String!) {
    diagram: createDiagram(slug: $slug) { id slug }
  }
`;

export default function CreateDiagram({ onClose }) {
  const { t } = useI18n();
  const [slug, setSlug] = React.useState("");
  const [createDiagram, { loading, error }] = useMutation(CREATE_DIAGRAM, {
    refetchQueries: ["diagrams"],
    onCompleted: onClose,
    onError: () => {} // Render the mutation error in the form.
  });

  return <form className="taisto-diagram-create" onSubmit={event => {
    event.preventDefault();
    if (slug.trim() && !loading) createDiagram({ variables: { slug: slug.trim() } });
  }}>
    <div>
      <label htmlFor="diagram-name">{t("diagramName")}</label>
      <input id="diagram-name" className="form-control" autoFocus required value={slug}
        onChange={event => setSlug(event.target.value)} disabled={loading} />
    </div>
    <button type="submit" className="btn btn-primary" disabled={loading || !slug.trim()}>
      {loading ? t("wait") : t("createDiagram")}
    </button>
    <button type="button" className="btn btn-secondary" disabled={loading} onClick={onClose}>{t("cancel")}</button>
    {error && <div role="alert" className="alert alert-danger">{t("requestFailed")}</div>}
  </form>;
}
