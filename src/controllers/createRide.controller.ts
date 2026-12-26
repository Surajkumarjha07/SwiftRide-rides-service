import { Request, Response } from "express";
import prisma from "../config/database.js";
import { Prisma, rideStatus } from "@prisma/client";
import internalPost, { ServiceError } from "../utils/internalPost.js";
import { captainServiceUrl } from "../utils/rideServiceUrls.js";

// saves the ride, then asks captain-service to find captains for it
async function handleCreateRide(req: Request, res: Response) {
    try {
        const { rideData } = req.body ?? {};

        if (!rideData?.rideId || !rideData?.userId) {
            res.status(400).json({
                message: "ride data is missing!"
            });
            return;
        }

        const ride = {
            fare: Math.round(Number(rideData.fare)),
            status: rideStatus.pending,
            destination: rideData.destination,
            destination_latitude: Number(rideData.destination_latitude),
            destination_longitude: Number(rideData.destination_longitude),
            pickUpLocation: rideData.pickUpLocation,
            pickUpLocation_latitude: Number(rideData.pickUpLocation_latitude),
            pickUpLocation_longitude: Number(rideData.pickUpLocation_longitude),
            rideId: rideData.rideId,
            userId: rideData.userId,
            vehicle: rideData.vehicle
        };

        // only one of several identical requests may search for captains
        if (!await claimRide(ride)) {
            res.status(409).json({
                message: "ride already requested!"
            });
            return;
        }

        let captainsFound: number;

        try {
            ({ captainsFound } = await internalPost<{ captainsFound: number }>(captainServiceUrl("/internal/find-captains"), { rideData }));
        } catch (error) {
            await markUnassigned(rideData.rideId);
            throw error;
        }

        if (captainsFound === 0) {
            await markUnassigned(rideData.rideId);
        }

        res.status(200).json({ captainsFound });
    } catch (error) {
        console.log("error in creating ride: ", (error as Error).message);
        const status = error instanceof ServiceError ? error.status : 500;

        res.status(status).json({
            message: "Could not request the ride!"
        });
    }
}

// true for a new ride, or one whose earlier attempt ended unassigned
async function claimRide(ride: Prisma.ridesCreateInput) {
    try {
        await prisma.rides.create({ data: ride });
        return true;
    } catch (error) {
        // P2002: a ride with this rideId already exists
        if ((error as { code?: string }).code !== "P2002") throw error;
    }

    const { count } = await prisma.rides.updateMany({
        where: { rideId: ride.rideId, userId: ride.userId, status: rideStatus.unassigned },
        data: ride
    });

    return count > 0;
}

async function markUnassigned(rideId: string) {
    await prisma.rides.updateMany({
        where: { rideId: rideId, status: rideStatus.pending },
        data: { status: rideStatus.unassigned }
    });
}

export default handleCreateRide;
