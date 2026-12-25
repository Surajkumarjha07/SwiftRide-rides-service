import { Request, Response } from "express";
import prisma from "../config/database.js";
import { rideStatus } from "@prisma/client";

async function handleUnassignRide(req: Request, res: Response) {
    try {
        const { rideId } = req.body ?? {};

        if (!rideId) {
            res.status(400).json({
                message: "rideId is missing!"
            });
            return;
        }

        const { count } = await prisma.rides.updateMany({
            where: { rideId: rideId, status: rideStatus.pending },
            data: { status: rideStatus.unassigned }
        });

        // false means the ride is no longer pending, for example a captain has just accepted it
        res.status(200).json({ unassigned: count > 0 });
    } catch (error) {
        console.log("error in unassigning ride: ", (error as Error).message);
        res.status(500).json({
            message: "Could not update the ride!"
        });
    }
}

export default handleUnassignRide;
