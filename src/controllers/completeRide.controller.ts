import { Request, Response } from "express";
import prisma from "../config/database.js";
import { paymentStatus, rideStatus } from "@prisma/client";

// only the captain assigned to a ride may complete it
async function handleCompleteRide(req: Request, res: Response) {
    try {
        const { rideId, captainId } = req.body ?? {};

        if (!rideId || !captainId) {
            res.status(400).json({
                message: "rideId or captainId is missing!"
            });
            return;
        }

        const ride = await prisma.rides.findUnique({ where: { rideId: rideId } });

        if (!ride || ride.captainId !== captainId) {
            res.status(403).json({
                message: "this ride is not assigned to you!"
            });
            return;
        }

        const paid = ride.payment_status === paymentStatus.success;

        if (ride.status !== rideStatus.assigned && !paid) {
            res.status(409).json({
                message: "this ride cannot be completed!"
            });
            return;
        }

        res.status(200).json({ paid, rideData: ride });
    } catch (error) {
        console.log("error in completing ride: ", (error as Error).message);
        res.status(500).json({
            message: "Could not complete the ride!"
        });
    }
}

export default handleCompleteRide;
