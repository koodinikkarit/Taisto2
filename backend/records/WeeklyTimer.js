import Immutable from "immutable";
import { scheduleWeekly } from "../schedule";

import {
    db
} from "../TaistoService";

const scheduleJobs = new Map();

export default class extends Immutable.Record({
	id: null,
    slug: "",
	minutes: 0,
	hours: 0,
	active: false,
	monday: false,
	tuesday: false,
	wednesday: false,
	thursday: false,
	friday: false,
	saturday: false,
	sunday: false
}) {
	constructor(props) {
		super(props);
		this.reschedule();
	}

	cancelSchedule() {
		scheduleJobs.get(this.id)?.cancel();
		scheduleJobs.delete(this.id);
	}

	reschedule() {
		this.cancelSchedule();
		if (!this.active) return;
		const id = this.id;
		const job = scheduleWeekly(this, () => executeWeeklyTimer(id));
		if (job) scheduleJobs.set(id, job);
	}

	get videoConnections() {
		return db.weeklyTimerVideoConnections.filter(p => p.weeklyTimerId === this.id);
	}

	get kwmConnections() {
		return db.weeklyTimerKwmConnections.filter(p => p.weeklyTimerId === this.id);
	}

	get defaultStates() {
		return db.weeklyTimerDefaultStates.filter(p => p.weeklyTimerId === this.id);
	}
}

function executeWeeklyTimer(id) {
	if (id) {
		db.weeklyTimerVideoConnections.filter(p => p.weeklyTimerId === id).forEach(weeklyTimerVideoConnection => {
			weeklyTimerVideoConnection.execute();
		});
		db.weeklyTimerKwmConnections.filter(p => p.weeklyTimerId === id).forEach(weeklyTimerKwmConnection => {
			weeklyTimerKwmConnection.execute();
		});
		db.weeklyTimerDefaultStates.filter(p => p.weeklyTimerId === id).forEach(p => p.execute());
	}
}
