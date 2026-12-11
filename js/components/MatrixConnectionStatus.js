import React from "react";
import { MATRIX_CONNECTION } from "../constants/matrix";

export default function MatrixConnectionStatus({ code, t }) {
	switch (code) {
		case MATRIX_CONNECTION.ADDRESS_NOT_FOUND:
			return <span className="taisto-connection is-off">{t("invalidAddress")}</span>;
		case MATRIX_CONNECTION.CONNECTED:
			return <span className="taisto-connection is-on">{t("connected")}</span>;
		case MATRIX_CONNECTION.DISCONNECTED:
			return <span className="taisto-connection is-off">{t("disconnected")}</span>;
		case MATRIX_CONNECTION.CONNECTING:
			return <span className="taisto-connection">{t("matrixConnectionConnecting")}</span>;
		default:
			return <span className="taisto-connection">{t("matrixConnectionUnknown")}</span>;
	}
}
