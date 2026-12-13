import {
    retrieveAllCarriages,
    retrieveCarriagesByTrain,
    retrieveCarriageById,
    retrieveCarriageClassCounts,
    retrieveTrainCapacityByCarriage,
    createCarriageWithSeats,
    updateCarriage,
    deleteCarriage,
} from '../queries/carriage.repository.js';
import { CARRIAGE_CLASSES, MAX_CARRIAGE_CAPACITY } from '../config/constants.js';
import { ok, created } from '../utils/http.js';
import { conflict, orNotFound, whenInUse } from '../utils/httpError.js';
import { requireFields, oneOf, positiveNumber } from '../utils/validate.js';

export const getAllCarriages        = async (req, res) => ok(res, await retrieveAllCarriages());
export const getCarriageClassCounts = async (req, res) => ok(res, await retrieveCarriageClassCounts());
export const getCarriagesByTrain    = async (req, res) => ok(res, await retrieveCarriagesByTrain(req.params.trainId));

export const getCarriageById = async (req, res) =>
    ok(res, orNotFound(await retrieveCarriageById(req.params.id), 'Carriage not found'));

export const getTrainCapacity = async (req, res) =>
    ok(res, orNotFound(await retrieveTrainCapacityByCarriage(req.params.trainId), 'Train has no carriages'));

const duplicateNumber = (error) => {
    throw error.code === 'ER_DUP_ENTRY' ? conflict('This train already has a carriage with that number') : error;
};

// POST /api/carriages — FR-14 input: train_id, carriage_number, class, capacity.
// Seats are generated with the carriage.
export const createCarriageHandler = async (req, res) => {
    requireFields(req.body, ['train_id', 'carriage_number', 'class', 'capacity']);
    const carriage = {
        train_id:        positiveNumber(req.body.train_id, 'train_id', { integer: true }),
        carriage_number: String(req.body.carriage_number).trim(),
        class:           oneOf(req.body.class, CARRIAGE_CLASSES, 'class'),
        capacity:        positiveNumber(req.body.capacity, 'capacity', { integer: true, max: MAX_CARRIAGE_CAPACITY }),
    };
    const id = await createCarriageWithSeats(carriage).catch(duplicateNumber);
    return created(res, await retrieveCarriageById(id), 'Carriage created successfully');
};

// PUT /api/carriages/:id — FR-14: number and class. The capacity stays, because
// the seats were generated from it and may already be booked.
export const updateCarriageHandler = async (req, res) => {
    requireFields(req.body, ['carriage_number', 'class']);
    const affected = await updateCarriage({
        carriage_id:     req.params.id,
        carriage_number: String(req.body.carriage_number).trim(),
        class:           oneOf(req.body.class, CARRIAGE_CLASSES, 'class'),
    }).catch(duplicateNumber);
    orNotFound(affected, 'Carriage not found');
    return ok(res, await retrieveCarriageById(req.params.id), 'Carriage updated successfully');
};

// DELETE /api/carriages/:id — seats cascade (FR-14), unless tickets reference them.
export const deleteCarriageHandler = async (req, res) => {
    const affected = await deleteCarriage(req.params.id)
        .catch(whenInUse('Cannot delete carriage: passengers have tickets for its seats'));
    orNotFound(affected, 'Carriage not found');
    return ok(res, null, 'Carriage deleted successfully');
};
