import {
    retrieveAllTrains,
    retrieveTrainById,
    retrieveTrainByStatus,
    retrieveTrainByType,
    retrieveTrainTypeAndStatusCounts,
    retrieveTrainCapacity,
    createTrain,
    updateTrain,
    deleteTrain,
} from '../queries/train.repository.js';
import { TRAIN_TYPES, TRAIN_STATUSES } from '../config/constants.js';
import { ok, created } from '../utils/http.js';
import { conflict, orNotFound, whenInUse } from '../utils/httpError.js';
import { requireFields, oneOf } from '../utils/validate.js';

// FR-13 create/update input: train_number (unique), type, driver_name, status.
const parseTrain = (body) => {
    requireFields(body, ['train_number', 'type', 'driver_name']);
    return {
        train_number: String(body.train_number).trim(),
        type:         oneOf(body.type, TRAIN_TYPES, 'type'),
        driver_name:  String(body.driver_name).trim(),
        status:       oneOf(body.status ?? 'active', TRAIN_STATUSES, 'status'),
    };
};

const onDuplicateNumber = (error) => {
    throw error.code === 'ER_DUP_ENTRY' ? conflict('Train number already exists') : error;
};

export const getAllTrains     = async (req, res) => ok(res, await retrieveAllTrains());
export const getTrainCounts   = async (req, res) => ok(res, await retrieveTrainTypeAndStatusCounts());
export const getTrainCapacity = async (req, res) => ok(res, await retrieveTrainCapacity());

export const getTrainByType = async (req, res) =>
    ok(res, await retrieveTrainByType(oneOf(req.params.type, TRAIN_TYPES, 'type')));

export const getTrainByStatus = async (req, res) =>
    ok(res, await retrieveTrainByStatus(oneOf(req.params.status, TRAIN_STATUSES, 'status')));

export const createTrainHandler = async (req, res) => {
    const id = await createTrain(parseTrain(req.body)).catch(onDuplicateNumber);
    return created(res, await retrieveTrainById(id), 'Train created successfully');
};

export const updateTrainHandler = async (req, res) => {
    const train = { ...parseTrain(req.body), train_id: req.params.id };
    orNotFound(await updateTrain(train).catch(onDuplicateNumber), 'Train not found');
    return ok(res, await retrieveTrainById(req.params.id), 'Train updated successfully');
};

// Super Admin only (FR-13).
export const deleteTrainHandler = async (req, res) => {
    const affected = await deleteTrain(req.params.id)
        .catch(whenInUse('Cannot delete train: journeys are scheduled on it'));
    orNotFound(affected, 'Train not found');
    return ok(res, null, 'Train deleted successfully');
};
