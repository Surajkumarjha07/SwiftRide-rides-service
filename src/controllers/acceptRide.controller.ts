import { Request, Response } from "express";
import prisma from "../config/database.js";
import { rideStatus } from "@prisma/client";
import sendProducerMessage from "../kafka/producers/producerTemplate.js";

async function handleAcceptRide(req: Request, res: Response) {
    try {
        const { captainId, rideData } = req.body ?? {};
        const rideId = rideData?.rideId;

        if (!captainId || !rideId) {
            res.status(400).json({
                message: "captainId or rideId is missing!"
            });
            return;
        }

        // only one request can move a ride out of pending, so two captains cannot both get it
        const { count } = await prisma.rides.updateMany({
            where: { rideId: rideId, status: rideStatus.pending },
            data: {
                captainId: captainId,
                status: rideStatus.assigned,
                vehicle: rideData.vehicle,
                vehicle_number: rideData.vehicle_number
            }
        });

        // the same captain retrying: an earlier attempt may have stopped before the event was sent
        const repeated = count === 0 && await prisma.rides.count({
            where: { rideId: rideId, captainId: captainId, status: rideStatus.assigned }
        }) > 0;

        if (count === 0 && !repeated) {
            res.status(409).json({
                message: "ride is no longer available!"
            });
            return;
        }

        try {
            await sendProducerMessage("ride-confirmed", { captainId, rideData });
        } catch (error) {
            // undo, so the ride is not left assigned without the user knowing
            await prisma.rides.updateMany({
                where: { rideId: rideId, captainId: captainId, status: rideStatus.assigned },
                data: { captainId: null, status: rideStatus.pending }
            });
            throw error;
        }

        res.status(200).json({
            message: "ride assigned!"
        });
    } catch (error) {
        console.log("error in accepting ride: ", (error as Error).message);
        res.status(500).json({
            message: "Could not accept the ride!"
        });
    }
}

export default handleAcceptRide;
