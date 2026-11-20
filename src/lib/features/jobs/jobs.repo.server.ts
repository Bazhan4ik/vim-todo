// All MongoDB access for jobs (collection `jobs`, see docs/job-schema.md). The searcher
// writes the postings; this file only writes your tracking fields (and `updatedAt`), and
// creates and fully owns the jobs you add yourself (`addedBy: "me"`). Deleting sets
// `deletedAt`, so the searcher won't add the job again.
import { error } from '@sveltejs/kit';
import type { Document } from 'mongodb';
import { collection } from '#lib/core/db.server.ts';
import { jobCreateSchema, newId, readJob, type Job, type JobCreate, type JobPatch } from './types';

// No setup: the searcher's setup (docs/job-schema.md) makes the indexes.
const jobs = () => collection<Document>('jobs');

/** Every job not deleted, without the posting's full text (see `getJob`). */
export async function listJobs(): Promise<Job[]> {
	const docs = await (await jobs())
		.aggregate([
			{ $match: { deletedAt: null } },
			{
				$addFields: {
					hasDescription: { $and: [{ $eq: [{ $type: '$description' }, 'string'] }, { $ne: ['$description', ''] }] }
				}
			},
			{ $project: { description: 0 } }
		])
		.toArray();
	return docs.map(readJob);
}

/** One job with the posting's full text. */
export async function getJob(id: string): Promise<{ job: Job; description: string | null } | null> {
	const doc = await (await jobs()).findOne({ _id: id as never, deletedAt: null });
	if (!doc) return null;
	return { job: readJob(doc), description: typeof doc.description === 'string' && doc.description ? doc.description : null };
}

/** A job you add yourself: a title and the empty values for everything else. */
export async function createJob(input: JobCreate): Promise<Job> {
	const { title, applied, subtasks } = jobCreateSchema.parse(input);
	const id = newId();
	const now = new Date();
	const doc = {
		_id: id,
		key: `me|${id}`,
		title,
		company: '',
		companyUrl: null,
		type: 'other',
		term: null,
		startDate: null,
		duration: null,
		locations: [],
		workMode: null,
		applyUrl: '',
		postingUrl: null,
		postedOn: null,
		deadline: null,
		pay: null,
		summary: '',
		skills: [],
		eligibility: null,
		materials: [],
		fit: null,
		description: null,
		contacts: [],
		applied,
		appliedAt: applied ? now : null,
		outcome: null,
		tags: [],
		note: '',
		subtasks,
		order: null,
		deletedAt: null,
		source: '',
		addedBy: 'me',
		addedAt: now,
		checkedAt: null,
		closedAt: null,
		updatedAt: now
	};
	await (await jobs()).insertOne(doc as Document);
	return readJob(doc);
}

/** Changes your fields of a job; a title only on a job you added (a posting keeps its own). */
export async function updateJob(id: string, patch: JobPatch): Promise<Job | null> {
	const col = await jobs();
	const current = await col.findOne({ _id: id as never, deletedAt: null }, { projection: { description: 0 } });
	if (!current) return null;
	if (patch.title !== undefined && current.addedBy !== 'me') {
		error(400, { message: 'A job the searcher found keeps the title of its posting.', code: 'posting_title' });
	}
	const set: Document = { ...patch, updatedAt: new Date() };
	if (patch.applied !== undefined && patch.applied !== (current.applied === true)) {
		set.appliedAt = patch.applied ? new Date() : null;
	}
	const doc = await col.findOneAndUpdate(
		{ _id: id as never, deletedAt: null },
		{ $set: set },
		{ returnDocument: 'after', projection: { description: 0 } }
	);
	return doc ? readJob(doc) : null;
}

/** Deletes jobs: they leave the list but stay stored, so the searcher won't add them again. */
export async function deleteJobs(ids: string[]): Promise<number> {
	const now = new Date();
	const result = await (await jobs()).updateMany(
		{ _id: { $in: ids as never[] }, deletedAt: null },
		{ $set: { deletedAt: now, updatedAt: now } }
	);
	return result.modifiedCount;
}

/** Brings deleted jobs back (Undo); returns them. */
export async function restoreJobs(ids: string[]): Promise<Job[]> {
	const col = await jobs();
	await col.updateMany({ _id: { $in: ids as never[] } }, { $set: { deletedAt: null, updatedAt: new Date() } });
	const docs = await col.find({ _id: { $in: ids as never[] }, deletedAt: null }, { projection: { description: 0 } }).toArray();
	return docs.map(readJob);
}

/** Removes jobs you added for good (the undo of adding them). Found postings are never removed. */
export async function discardJobs(ids: string[]): Promise<void> {
	await (await jobs()).deleteMany({ _id: { $in: ids as never[] }, addedBy: 'me' });
}

/** Saves the list's order: `ids` are the jobs top to bottom. */
export async function reorderJobs(ids: string[]): Promise<void> {
	if (ids.length === 0) return;
	await (await jobs()).bulkWrite(
		ids.map((id, order) => ({ updateOne: { filter: { _id: id as never }, update: { $set: { order } } } }))
	);
}
