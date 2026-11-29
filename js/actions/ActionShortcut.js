import { SET_DIAGRAM_VIDEO_CONNECTION } from "../constants/actionconstants";

export const setDiagramVideoConnection = (screenId, cpu) => ({
	type: SET_DIAGRAM_VIDEO_CONNECTION,
	screenId,
	cpu
});
