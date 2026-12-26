import { Request, Response } from "express";
import prisma from "../config/database.js";
import { paymentStatus, rideStatus } from "@prisma/client";

// tells payment-service how much to charge and who to credit
async function handlePaymentDetails(req: Request, res: Response) {
    try {
        const { rideId, userId } = req.body ?? {};

        if (!rideId || !userId) {
            res.status(400).json({
                message: "rideId or userId is missing!"
            });
            return;
        }

        const ride = await prisma.rides.findUnique({ where: { rideId: rideId } });

        if (!ride || ride.userId !== userId) {
            res.status(404).json({
                message: "ride not found!"
            });
            return;
        }

        if (ride.status !== rideStatus.assigned || ride.payment_status === paymentStatus.success || !ride.captainId || !ride.fare) {
            res.status(409).json({
                message: "this ride cannot be paid for!"
            });
            return;
        }

        res.status(200).json({ fare: ride.fare, captainId: ride.captainId });
    } catch (error) {
        console.log("error in fetching payment details: ", (error as Error).message);
        res.status(500).json({
            message: "Could not fetch the ride!"
        });
    }
}

export default handlePaymentDetails;
